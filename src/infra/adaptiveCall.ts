/**
 * Integração da performance no caminho direto (mesh): liga o motor
 * adaptativo (domain/mediaQuality + infra/mediaStats), o Opus via SDP, a
 * política de segundo plano (infra/systemPip) e a escada de reconexão
 * (domain/reconnect) a cada RTCPeerConnection do directCall.
 *
 * Regras que este módulo garante:
 *  - ÁUDIO PRIORITÁRIO: o sender de áudio é aplicado primeiro, com
 *    prioridade alta e piso do domínio; vídeo/facecam degradam antes.
 *  - DOIS TETOS: o degrau adaptativo nunca fura os tetos que já existiam
 *    (qualidade escolhida pela pessoa + qualidade por audiência no sender
 *    principal; facecamEncoding no sender da facecam). O encoding final é
 *    o mínimo dos tetos em bitrate/fps e o máximo em escala.
 *  - SEGUNDO PLANO é uma camada sobre o estado adaptativo (não o
 *    substitui): ocultar reduz o degrau efetivo e pausar a facecam;
 *    voltar restaura na hora o degrau que o motor tinha, sem esperar a
 *    histerese de subida. O áudio não muda por visibilidade.
 *  - Audiência (somente-recepção) nunca tem sender aplicado; o monitor
 *    dela só alimenta o indicador de conexão.
 *  - Reconexão: graça em "disconnected", ICE restart só de quem ofereceu
 *    originalmente (o polite aguarda; se não voltar, reentra), reentrar
 *    recriando o peer (callback do directCall, preservando papel, tracks
 *    e live) com backoff, e desistir só ao esgotar a política.
 *    Limite do sinalizador atual: o token da sala expira em 60 s e o
 *    Worker recusa uid duplicado, então reabrir o WebSocket com o mesmo
 *    token não é caminho — por isso "reentrar" recria o peer na mesma
 *    sinalização (a oferta nova chega ao outro lado como renegociação
 *    com ICE novo; se o outro lado já tiver descartado o peer, vira
 *    conexão nova). Queda do próprio WebSocket continua encerrando a
 *    chamada com mensagem humana (precisaria de token novo via join()).
 */
import {
  createAdaptiveState,
  decideQuality,
  initialQuality,
  readEnvironmentHints,
  MAX_LEVEL,
  type AdaptiveState,
  type ConnectionLevel,
  type DeviceHint,
  type NetworkHint,
  type TransmissionKind,
} from "../domain/mediaQuality";
import {
  decideRecovery,
  RECONNECT_POLICY,
  type ReconnectStatus,
} from "../domain/reconnect";
import {
  applyAudioSenderQuality,
  applySenderQuality,
  createStatsMonitor,
  opusPreferencesFor,
  safeApplyOpusPreferences,
  type SenderLike,
} from "./mediaStats";
import { hiddenMediaPolicy } from "./systemPip";

export type SenderCeiling = {
  maxBitrate: number;
  maxFramerate: number;
  scaleResolutionDownBy: number;
};

export type AdaptiveContext = {
  kind: TransmissionKind;
  /** Cópias no mesh (peers conectados) para o teto/decisão do domínio. */
  viewers: number;
  /** false = audiência somente-recepção: nada é aplicado nos senders. */
  publishing: boolean;
  hidden: boolean;
  /** Teto já existente do sender principal (usuário + audiência). */
  mainCeiling?: SenderCeiling | null;
  /** Teto já existente da facecam (facecamEncoding). */
  facecamCeiling?: SenderCeiling | null;
  hints?: { network: NetworkHint; device: DeviceHint };
};

export type AdaptiveStatus = {
  level: ConnectionLevel;
  reason?: string;
  /** Degrau efetivo aplicado (0 melhor … 5 só áudio), já com segundo plano. */
  step: number;
};

/** Aviso simples de economia em rede móvel (saveData/2G/3G), ou undefined. */
export function dataSaverWarning(network: NetworkHint): string | undefined {
  if (network.saveData)
    return "Economia de dados ligada: a qualidade foi reduzida para gastar menos internet.";
  const type = network.effectiveType?.toLowerCase();
  if (type === "slow-2g" || type === "2g")
    return "Rede móvel muito lenta: vídeo mínimo para proteger o áudio e gastar menos dados.";
  if (type === "3g")
    return "Rede móvel lenta (3G): qualidade reduzida para não travar nem gastar dados à toa.";
  return undefined;
}

function initialAssessment(network: NetworkHint, reasons: string[]): AdaptiveStatus["level"] {
  const type = network.effectiveType?.toLowerCase();
  if (type === "slow-2g" || type === "2g") return "critica";
  if (type === "3g") return "fraca";
  return reasons.length && network.saveData ? "oscilando" : "boa";
}

/** Aplica o teto pré-existente sobre o encoding que o degrau definiu. */
async function clampToCeiling(sender: SenderLike, ceiling?: SenderCeiling | null) {
  if (!ceiling) return;
  try {
    const params = sender.getParameters();
    const encoding = params.encodings?.[0];
    if (!encoding || encoding.active === false) return;
    encoding.maxBitrate = Math.min(encoding.maxBitrate ?? ceiling.maxBitrate, ceiling.maxBitrate);
    encoding.maxFramerate = Math.min(encoding.maxFramerate ?? ceiling.maxFramerate, ceiling.maxFramerate);
    encoding.scaleResolutionDownBy = Math.max(
      encoding.scaleResolutionDownBy ?? ceiling.scaleResolutionDownBy,
      ceiling.scaleResolutionDownBy,
    );
    await sender.setParameters(params);
  } catch {
    /* teto é otimização: navegador que recusa não quebra a chamada */
  }
}

/**
 * Wrapper sem `track`: applySenderQuality trocaria o contentHint da track
 * (tela "detail"/jogo "motion" definidos na captura) pelo do perfil.
 * Quem manda no contentHint continua sendo a captura.
 */
const withoutTrack = (sender: RTCRtpSender): SenderLike => ({
  getParameters: () => sender.getParameters(),
  setParameters: (params) => sender.setParameters(params),
});

export type AdaptivePeer = {
  /** Reaplica o degrau efetivo (tracks/tetos/visibilidade mudaram). */
  refresh: () => Promise<void>;
  /** Começa o monitor de estatísticas (peer conectado). Idempotente. */
  start: () => void;
  stop: () => void;
  /** Opus na descrição local (oferta/resposta) antes de setLocalDescription. */
  withOpus: <T extends RTCSessionDescriptionInit>(desc: T) => T;
  status: () => AdaptiveStatus;
};

export function createAdaptivePeer(opts: {
  pc: RTCPeerConnection;
  getSenders: () => {
    audio?: RTCRtpSender | null;
    main?: RTCRtpSender | null;
    facecam?: RTCRtpSender | null;
  };
  getContext: () => AdaptiveContext;
  onStatus: (status: AdaptiveStatus) => void;
  now?: () => number;
  monitorIntervalMs?: number;
}): AdaptivePeer {
  const now = opts.now ?? (() => Date.now());
  const first = opts.getContext();
  const hints = first.hints ?? readEnvironmentHints();
  const initial = initialQuality(first.kind, {
    network: hints.network,
    device: hints.device,
    viewers: first.viewers,
    hidden: false, // segundo plano é camada, não estado (ver topo)
  });
  let kind = first.kind;
  let state: AdaptiveState = createAdaptiveState(initial.level, now());
  let status: AdaptiveStatus = {
    level: initialAssessment(hints.network, initial.reasons),
    reason: initial.reasons[0],
    step: effectiveStep(first),
  };
  let monitor: { stop: () => void } | undefined;
  let stopped = false;
  let queue: Promise<void> = Promise.resolve();

  function effectiveStep(context: AdaptiveContext): number {
    if (!context.hidden || !context.publishing) return state.level;
    const policy = hiddenMediaPolicy({ hidden: true, transmitting: context.kind });
    return Math.min(MAX_LEVEL, Math.max(state.level, policy.capLevel));
  }

  function publish(next: AdaptiveStatus) {
    if (next.level === status.level && next.reason === status.reason && next.step === status.step)
      return;
    status = next;
    if (!stopped) opts.onStatus(status);
  }

  async function applyNow() {
    if (stopped) return;
    const context = opts.getContext();
    if (context.kind !== kind) {
      // Troca de transmissão (câmera ↔ tela/jogo): nunca sobe de uma vez;
      // parte do pior entre o degrau atual e o inicial do novo tipo.
      const fresh = context.hints ?? readEnvironmentHints();
      const start = initialQuality(context.kind, {
        network: fresh.network, device: fresh.device, viewers: context.viewers,
      });
      state = createAdaptiveState(Math.max(state.level, start.level), now());
      kind = context.kind;
    }
    const step = effectiveStep(context);
    publish({ ...status, step });
    if (!context.publishing) return;
    const senders = opts.getSenders();
    // Áudio primeiro e no degrau do motor (visibilidade não o reduz).
    if (senders.audio)
      await applyAudioSenderQuality(withoutTrack(senders.audio), context.kind, state.level);
    if (senders.main) {
      await applySenderQuality(withoutTrack(senders.main), context.kind, step);
      await clampToCeiling(withoutTrack(senders.main), context.mainCeiling);
    }
    if (senders.facecam) {
      const facecamStep = context.hidden ? MAX_LEVEL : step;
      await applySenderQuality(withoutTrack(senders.facecam), "facecam", facecamStep);
      await clampToCeiling(withoutTrack(senders.facecam), context.facecamCeiling);
    }
  }

  const refresh = () => {
    queue = queue.then(applyNow, applyNow);
    return queue;
  };

  return {
    refresh,
    start() {
      if (monitor || stopped || typeof opts.pc.getStats !== "function") return;
      monitor = createStatsMonitor(opts.pc, {
        intervalMs: opts.monitorIntervalMs,
        onSample: ({ sample }) => {
          // Durante a reconexão as estatísticas não medem a rede: quem
          // manda é a escada de reconexão, não o motor de qualidade.
          if (stopped || (opts.pc.connectionState && opts.pc.connectionState !== "connected"))
            return;
          const context = opts.getContext();
          const fresh = context.hints ?? readEnvironmentHints();
          const decision = decideQuality(state, {
            kind: context.kind,
            // Audiência não envia: o uplink dela não mede a live que recebe.
            sample: context.publishing
              ? sample
              : { ...sample, availableOutgoingBitrateBps: null },
            nowMs: now(),
            viewers: context.viewers,
            network: fresh.network,
            device: fresh.device,
            hidden: false, // camada de visibilidade fica fora do estado
          });
          const changed = decision.level !== state.level;
          state = decision.state;
          kind = context.kind;
          publish({
            level: decision.assessment.level,
            reason: decision.assessment.reasons[0] ?? decision.reason,
            step: effectiveStep(context),
          });
          if (changed) void refresh();
        },
      });
    },
    stop() {
      stopped = true;
      monitor?.stop();
      monitor = undefined;
    },
    withOpus(desc) {
      if (!desc.sdp) return desc;
      const context = opts.getContext();
      return {
        ...desc,
        sdp: safeApplyOpusPreferences(
          desc.sdp,
          opusPreferencesFor(context.kind, state.level),
        ),
      };
    },
    status: () => status,
  };
}

/* ------------------------------------------------------------ reconexão */

export type RecoveryCounts = {
  iceRestartsTried: number;
  rejoinsTried: number;
  downSinceMs: number | null;
};

export type RecoveryController = {
  /** Chamar em onconnectionstatechange/oniceconnectionstatechange/online/offline. */
  handleStateChange: () => void;
  stop: () => void;
  status: () => ReconnectStatus;
  counts: () => RecoveryCounts;
};

/**
 * Executa a escada de domain/reconnect para um peer. Quem ofereceu
 * originalmente faz o ICE restart; o polite aguarda a oferta de restart
 * do outro lado e, se ela não vier, reentra recriando o peer (virando
 * quem oferece). Timers injetáveis para teste.
 */
export function createRecoveryController(opts: {
  isOfferer: () => boolean;
  getState: () => {
    connectionState?: string | null;
    iceConnectionState?: string | null;
    online?: boolean;
  };
  onIceRestart: () => void;
  onRejoin: (counts: RecoveryCounts) => void;
  onGiveUp: (reason: string) => void;
  onStatus: (status: ReconnectStatus, reason?: string) => void;
  initial?: RecoveryCounts;
  now?: () => number;
  random?: () => number;
  setTimeoutFn?: (cb: () => void, ms: number) => unknown;
  clearTimeoutFn?: (handle: unknown) => void;
}): RecoveryController {
  const now = opts.now ?? (() => Date.now());
  const setFn = opts.setTimeoutFn ?? ((cb, ms) => setTimeout(cb, ms));
  const clearFn = opts.clearTimeoutFn ?? ((h) => clearTimeout(h as never));
  let counts: RecoveryCounts = opts.initial
    ? { ...opts.initial }
    : { iceRestartsTried: 0, rejoinsTried: 0, downSinceMs: null };
  let status: ReconnectStatus = counts.downSinceMs !== null ? "reconectando" : "conectado";
  let timer: unknown;
  let stopped = false;
  let gaveUp = false;

  const cancel = () => {
    if (timer !== undefined) clearFn(timer);
    timer = undefined;
  };
  const schedule = (ms: number) => {
    cancel();
    timer = setFn(() => {
      timer = undefined;
      evaluate();
    }, Math.max(0, ms));
  };
  const publish = (next: ReconnectStatus, reason?: string) => {
    if (next === status && next === "conectado") return;
    status = next;
    if (!stopped) opts.onStatus(next, reason);
  };

  function evaluate() {
    if (stopped || gaveUp) return;
    const current = opts.getState();
    const decision = decideRecovery({
      connectionState: current.connectionState,
      iceConnectionState: current.iceConnectionState,
      online: current.online,
      disconnectedForMs: counts.downSinceMs !== null ? now() - counts.downSinceMs : 0,
      iceRestartsTried: counts.iceRestartsTried,
      rejoinsTried: counts.rejoinsTried,
      random: opts.random,
    });
    if (decision.action === "nenhuma") {
      cancel();
      counts = { iceRestartsTried: 0, rejoinsTried: 0, downSinceMs: null };
      publish("conectado");
      return;
    }
    counts.downSinceMs ??= now();
    publish(decision.status, decision.reason);
    switch (decision.action) {
      case "esperar-rede":
        cancel(); // o evento "online" reavalia; offline não queima tentativa
        return;
      case "aguardar":
        // Graça do disconnected (ou conectando): reavalia ao fim dela.
        schedule(Math.max(decision.delayMs, 250));
        return;
      case "ice-restart": {
        counts.iceRestartsTried += 1;
        const act = () => {
          if (stopped || gaveUp) return;
          // Só quem ofereceu reinicia o ICE; o polite aguarda a oferta
          // de restart e conta o ciclo para depois reentrar se não vier.
          if (opts.isOfferer()) opts.onIceRestart();
          schedule(RECONNECT_POLICY.disconnectedGraceMs);
        };
        if (decision.delayMs > 0) {
          cancel();
          timer = setFn(() => { timer = undefined; act(); }, decision.delayMs);
        } else act();
        return;
      }
      case "reentrar": {
        const next: RecoveryCounts = {
          iceRestartsTried: 0,
          rejoinsTried: counts.rejoinsTried + 1,
          downSinceMs: counts.downSinceMs,
        };
        const act = () => {
          if (stopped || gaveUp) return;
          stopped = true; // o peer novo ganha controlador próprio
          opts.onRejoin(next);
        };
        if (decision.delayMs > 0) {
          cancel();
          timer = setFn(() => { timer = undefined; act(); }, decision.delayMs);
        } else act();
        return;
      }
      case "desistir":
        gaveUp = true;
        cancel();
        publish("encerrado", decision.reason);
        opts.onGiveUp(decision.reason);
        return;
    }
  }

  return {
    handleStateChange: evaluate,
    stop() {
      stopped = true;
      cancel();
    },
    status: () => status,
    counts: () => ({ ...counts }),
  };
}
