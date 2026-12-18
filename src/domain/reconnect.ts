/**
 * Política de reconexão — domínio puro, sem WebRTC/DOM/timers.
 *
 * Princípio: uma oscilação de rede nunca derruba a live nem expulsa ninguém
 * da sala. A escada de recuperação, do mais leve ao mais pesado:
 *  1. aguardar (disconnected costuma voltar sozinho em poucos segundos);
 *  2. ICE restart na mesma RTCPeerConnection (troca o caminho de rede sem
 *     recriar mídia, tiles nem estado da live);
 *  3. reentrar na sala (nova conexão/sinalização) mantendo papel e live;
 *  4. desistir com mensagem clara — só depois de esgotar as tentativas.
 * Sem rede (offline) não queima tentativas: espera o evento "online".
 *
 * Pontos de integração (coordenador, em directCall/useCall):
 *  - `pc.onconnectionstatechange` / `pc.oniceconnectionstatechange` →
 *    `decideRecovery(...)`; ação "ice-restart" → renegociar com
 *    `pc.createOffer({ iceRestart: true })` (só quem ofereceu originalmente,
 *    ou coordenar via sinalização para não colidir ofertas);
 *  - `window.addEventListener("offline"/"online")` → eventos do reducer;
 *  - ação "reentrar" → fechar só aquele peer (ou a sinalização) e chamar o
 *    mesmo caminho de entrada da sala, preservando `role`/live e as tracks
 *    locais — nunca parar as tracks nem encerrar a transmissão;
 *  - UI: estado "reconectando"/"sem-rede" alimenta o ConnectionQuality e um
 *    aviso discreto; a live continua listada durante toda a recuperação.
 */

export type ReconnectStatus = "conectado" | "reconectando" | "sem-rede" | "encerrado";

export type RecoveryAction =
  | "nenhuma"
  | "aguardar"
  | "ice-restart"
  | "reentrar"
  | "esperar-rede"
  | "desistir";

export const RECONNECT_POLICY = {
  /** Tempo de graça para "disconnected" voltar sozinho antes do ICE restart. */
  disconnectedGraceMs: 5_000,
  /** ICE restarts tentados antes de reentrar na sala. */
  maxIceRestarts: 2,
  /** Reentradas tentadas antes de desistir. */
  maxRejoins: 3,
  /** Teto total de recuperação contínua antes de desistir. */
  maxRecoveryMs: 120_000,
  backoffBaseMs: 1_000,
  backoffCapMs: 15_000,
} as const;

/**
 * Backoff exponencial com jitter total ("full jitter"): atraso sorteado entre
 * 0 e min(teto, base × 2^tentativa). O jitter evita que todos os participantes
 * reconectem no mesmo instante quando a rede/sala volta. `random` injetável
 * para teste determinístico.
 */
export function reconnectDelayMs(
  attempt: number,
  opts: { baseMs?: number; capMs?: number; random?: () => number } = {},
): number {
  const base = opts.baseMs ?? RECONNECT_POLICY.backoffBaseMs;
  const cap = opts.capMs ?? RECONNECT_POLICY.backoffCapMs;
  const random = opts.random ?? Math.random;
  const ceiling = Math.min(cap, base * 2 ** Math.max(0, Math.floor(attempt)));
  return Math.round(ceiling * Math.min(1, Math.max(0, random())));
}

export type RecoveryInput = {
  /** RTCPeerConnection.connectionState. */
  connectionState?: string | null;
  /** RTCPeerConnection.iceConnectionState. */
  iceConnectionState?: string | null;
  /** navigator.onLine. */
  online?: boolean;
  /** Há quanto tempo está desconectado/reconectando (ms). */
  disconnectedForMs?: number;
  iceRestartsTried?: number;
  rejoinsTried?: number;
  /** Tentativa atual (para o backoff). */
  attempt?: number;
  random?: () => number;
};

export type RecoveryDecision = {
  action: RecoveryAction;
  status: ReconnectStatus;
  /** Esperar isto antes de executar a ação (0 = já). */
  delayMs: number;
  /** A live/sala deve ser mantida durante esta recuperação. */
  preserveLive: true;
  reason: string;
};

/**
 * Decide o próximo passo de recuperação para um peer (ou para a sinalização,
 * tratando "closed" como queda). Nunca decide encerrar a live: mesmo ao
 * "desistir" de um peer, quem decide o fim da transmissão é a pessoa.
 */
export function decideRecovery(input: RecoveryInput): RecoveryDecision {
  const base = { preserveLive: true as const };
  const attempt = input.attempt ?? (input.iceRestartsTried ?? 0) + (input.rejoinsTried ?? 0);
  const delay = () => reconnectDelayMs(attempt, { random: input.random });

  if (input.online === false) {
    return {
      ...base,
      action: "esperar-rede",
      status: "sem-rede",
      delayMs: 0,
      reason: "Sem internet no aparelho. A live fica aberta e reconecta sozinha quando a rede voltar.",
    };
  }

  const state = input.connectionState ?? input.iceConnectionState ?? "";
  const ice = input.iceConnectionState ?? "";
  const disconnectedFor = input.disconnectedForMs ?? 0;
  const iceRestarts = input.iceRestartsTried ?? 0;
  const rejoins = input.rejoinsTried ?? 0;

  if (state === "connected" || state === "completed" || ice === "connected" || ice === "completed") {
    return { ...base, action: "nenhuma", status: "conectado", delayMs: 0, reason: "Conexão restabelecida." };
  }
  if (state === "new" || state === "connecting" || ice === "new" || ice === "checking") {
    return { ...base, action: "aguardar", status: "reconectando", delayMs: 0, reason: "Conectando…" };
  }

  const exhausted =
    rejoins >= RECONNECT_POLICY.maxRejoins || disconnectedFor >= RECONNECT_POLICY.maxRecoveryMs;

  if (state === "disconnected" || ice === "disconnected") {
    if (disconnectedFor < RECONNECT_POLICY.disconnectedGraceMs) {
      return {
        ...base,
        action: "aguardar",
        status: "reconectando",
        delayMs: RECONNECT_POLICY.disconnectedGraceMs - disconnectedFor,
        reason: "Conexão oscilou; aguardando ela voltar sozinha antes de mexer.",
      };
    }
    if (iceRestarts < RECONNECT_POLICY.maxIceRestarts) {
      return {
        ...base,
        action: "ice-restart",
        status: "reconectando",
        delayMs: delay(),
        reason: "A oscilação não passou: tentando um caminho de rede novo sem sair da sala.",
      };
    }
    if (!exhausted) {
      return {
        ...base,
        action: "reentrar",
        status: "reconectando",
        delayMs: delay(),
        reason: "Reconectando à sala mantendo a live aberta.",
      };
    }
    return desistir(base);
  }

  if (state === "failed" || ice === "failed") {
    if (iceRestarts < RECONNECT_POLICY.maxIceRestarts) {
      return {
        ...base,
        action: "ice-restart",
        status: "reconectando",
        delayMs: delay(),
        reason: "O caminho de rede falhou: tentando outro sem derrubar a live.",
      };
    }
    if (!exhausted) {
      return {
        ...base,
        action: "reentrar",
        status: "reconectando",
        delayMs: delay(),
        reason: "Reconectando à sala mantendo a live aberta.",
      };
    }
    return desistir(base);
  }

  if (state === "closed") {
    if (!exhausted) {
      return {
        ...base,
        action: "reentrar",
        status: "reconectando",
        delayMs: delay(),
        reason: "A conexão fechou: reentrando na sala sem encerrar a live.",
      };
    }
    return desistir(base);
  }

  return { ...base, action: "aguardar", status: "reconectando", delayMs: 0, reason: "Verificando a conexão…" };
}

function desistir(base: { preserveLive: true }): RecoveryDecision {
  return {
    ...base,
    action: "desistir",
    status: "encerrado",
    delayMs: 0,
    reason: "Não foi possível reconectar agora. Verifique a internet e tente entrar de novo — a sala continua existindo.",
  };
}

/* ------------------------------------------------------------ máquina */

export type ReconnectState = {
  status: ReconnectStatus;
  attempt: number;
  iceRestartsTried: number;
  rejoinsTried: number;
  /** Início da queda atual (ms), null quando conectado. */
  downSinceMs: number | null;
};

export const initialReconnectState: ReconnectState = {
  status: "conectado",
  attempt: 0,
  iceRestartsTried: 0,
  rejoinsTried: 0,
  downSinceMs: null,
};

export type ReconnectEvent =
  | { type: "conectou" }
  | { type: "caiu" }
  | { type: "offline" }
  | { type: "online" }
  | { type: "tentou-ice-restart" }
  | { type: "tentou-reentrar" }
  | { type: "desistiu" }
  | { type: "encerrou" };

/**
 * Redutor puro do estado de reconexão. "offline" não conta como tentativa e
 * "online" volta para "reconectando" com as contagens preservadas; só
 * "conectou" zera tudo. Quem encerra de propósito vai para "encerrado" e
 * nenhum evento de rede o ressuscita (só uma nova entrada cria estado novo).
 */
export function reconnectReducer(
  state: ReconnectState,
  event: ReconnectEvent,
  nowMs = 0,
): ReconnectState {
  if (state.status === "encerrado" && event.type !== "conectou") return state;
  switch (event.type) {
    case "conectou":
      return { ...initialReconnectState };
    case "encerrou":
    case "desistiu":
      return { ...state, status: "encerrado" };
    case "offline":
      return {
        ...state,
        status: "sem-rede",
        downSinceMs: state.downSinceMs ?? nowMs,
      };
    case "online":
      return state.status === "sem-rede"
        ? { ...state, status: "reconectando" }
        : state;
    case "caiu":
      return state.status === "conectado"
        ? { ...state, status: "reconectando", downSinceMs: nowMs }
        : { ...state, downSinceMs: state.downSinceMs ?? nowMs };
    case "tentou-ice-restart":
      return {
        ...state,
        status: state.status === "sem-rede" ? "sem-rede" : "reconectando",
        attempt: state.attempt + 1,
        iceRestartsTried: state.iceRestartsTried + 1,
        downSinceMs: state.downSinceMs ?? nowMs,
      };
    case "tentou-reentrar":
      return {
        ...state,
        status: state.status === "sem-rede" ? "sem-rede" : "reconectando",
        attempt: state.attempt + 1,
        rejoinsTried: state.rejoinsTried + 1,
        // Reentrar cria peer novo: ICE restarts voltam a estar disponíveis.
        iceRestartsTried: 0,
        downSinceMs: state.downSinceMs ?? nowMs,
      };
  }
}

/** Rótulo curto e calmo para a interface. */
export function reconnectLabel(status: ReconnectStatus): string {
  return {
    conectado: "Conectado",
    reconectando: "Reconectando… a live continua aberta",
    "sem-rede": "Sem internet — reconecta sozinho quando voltar",
    encerrado: "Conexão encerrada",
  }[status];
}
