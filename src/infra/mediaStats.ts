/**
 * Coleta e aplicação de mídia sobre WebRTC — infraestrutura fina e defensiva.
 *
 * Tudo aqui é feature-detect + try/catch: navegador que não suporta um campo
 * (priority, jitterBufferTarget, SDP diferente…) nunca quebra a chamada; no
 * pior caso, a qualidade simplesmente não muda naquele degrau. A decisão de
 * QUAL degrau usar é do domínio (domain/mediaQuality.ts); aqui só medimos e
 * aplicamos.
 *
 * Integração típica (coordenador):
 *   const monitor = createStatsMonitor(pc, { onSample: ({ sample }) => {
 *     const d = decideQuality(state, { kind, sample, nowMs: Date.now(), viewers });
 *     state = d.state;
 *     if (d.action !== "manter") {
 *       void applySenderQuality(videoSender, kind, d.level);
 *       void applyAudioSenderQuality(audioSender, kind, d.level);
 *     }
 *   }});
 *   // ao encerrar o peer: monitor.stop()
 * SDP: `safeApplyOpusPreferences(sdp, opusPreferencesFor(kind, level))` sobre
 * oferta E resposta antes de setLocalDescription (opcional; ver nota abaixo).
 */
import {
  clampAudioBps,
  profileFor,
  stepFor,
  type MediaStatsSample,
  type TransmissionKind,
} from "../domain/mediaQuality";

/* ------------------------------------------------------- getStats → domínio */

export type RawStat = Record<string, unknown> & {
  type?: string;
  id?: string;
  timestamp?: number;
  kind?: string;
  mediaType?: string;
};

/** Contadores acumulados guardados entre amostras para calcular taxas. */
export type StatsSnapshot = {
  timestampMs: number;
  outboundBytes: number;
  inboundBytes: number;
  packetsLost: number;
  packetsReceived: number;
  framesDropped: number;
  framesReceived: number;
  freezeCount: number;
};

export type NormalizedStats = {
  sample: MediaStatsSample;
  snapshot: StatsSnapshot;
  details: {
    qualityLimitationReason: string | null;
    availableIncomingBitrateBps: number | null;
    candidatePairState: string | null;
  };
};

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function statKind(stat: RawStat): string {
  return String(stat.kind ?? stat.mediaType ?? "");
}

/** Aceita RTCStatsReport (Map/forEach), Map, array de stats ou iterável. */
export function statsToArray(report: unknown): RawStat[] {
  if (!report) return [];
  if (Array.isArray(report)) return report as RawStat[];
  const out: RawStat[] = [];
  const maybe = report as { forEach?: (cb: (value: unknown, key: unknown) => void) => void };
  if (typeof maybe.forEach === "function") {
    maybe.forEach((value) => out.push(value as RawStat));
    return out;
  }
  if (typeof (report as Iterable<unknown>)[Symbol.iterator] === "function") {
    for (const entry of report as Iterable<unknown>) {
      out.push((Array.isArray(entry) ? entry[1] : entry) as RawStat);
    }
  }
  return out;
}

/**
 * Normaliza um RTCStatsReport para a amostra do domínio. Taxas (bitrate,
 * perda, quadros descartados) são calculadas por diferença entre amostras —
 * passe o `snapshot` anterior; sem ele, usa os campos instantâneos que o
 * navegador oferece (fractionLost, jitter, RTT, bitrate disponível).
 */
export function normalizeStats(report: unknown, previous?: StatsSnapshot | null): NormalizedStats {
  const stats = statsToArray(report);
  let timestampMs = 0;
  let outboundBytes = 0;
  let inboundBytes = 0;
  let packetsLost = 0;
  let packetsReceived = 0;
  let framesDropped = 0;
  let framesReceived = 0;
  let freezeCount = 0;
  let jitterMs: number | null = null;
  let fractionLost: number | null = null;
  let rttMs: number | null = null;
  let availableOutgoing: number | null = null;
  let availableIncoming: number | null = null;
  let qualityLimitationReason: string | null = null;
  let candidatePairState: string | null = null;

  for (const stat of stats) {
    if (!stat || typeof stat !== "object") continue;
    timestampMs = Math.max(timestampMs, num(stat.timestamp) ?? 0);
    switch (stat.type) {
      case "outbound-rtp": {
        outboundBytes += num(stat.bytesSent) ?? 0;
        if (typeof stat.qualityLimitationReason === "string" && stat.qualityLimitationReason !== "none") {
          qualityLimitationReason = stat.qualityLimitationReason;
        }
        break;
      }
      case "inbound-rtp": {
        inboundBytes += num(stat.bytesReceived) ?? 0;
        packetsLost += num(stat.packetsLost) ?? 0;
        packetsReceived += num(stat.packetsReceived) ?? 0;
        framesDropped += num(stat.framesDropped) ?? 0;
        framesReceived += num(stat.framesReceived) ?? num(stat.framesDecoded) ?? 0;
        freezeCount += num(stat.freezeCount) ?? 0;
        const jitter = num(stat.jitter);
        // O jitter que picota a voz é o do áudio; vídeo entra como reserva.
        if (jitter !== null && (statKind(stat) === "audio" || jitterMs === null)) {
          jitterMs = Math.max(jitterMs ?? 0, jitter * 1000);
        }
        break;
      }
      case "remote-inbound-rtp": {
        const fraction = num(stat.fractionLost);
        if (fraction !== null) fractionLost = Math.max(fractionLost ?? 0, fraction);
        const jitter = num(stat.jitter);
        if (jitter !== null) jitterMs = Math.max(jitterMs ?? 0, jitter * 1000);
        const rtt = num(stat.roundTripTime);
        if (rtt !== null && rttMs === null) rttMs = rtt * 1000;
        break;
      }
      case "candidate-pair": {
        const nominated = stat.nominated === true || stat.selected === true;
        const state = typeof stat.state === "string" ? stat.state : null;
        if (nominated || state === "succeeded") {
          candidatePairState = state;
          const rtt = num(stat.currentRoundTripTime);
          if (rtt !== null) rttMs = rtt * 1000;
          availableOutgoing = num(stat.availableOutgoingBitrate) ?? availableOutgoing;
          availableIncoming = num(stat.availableIncomingBitrate) ?? availableIncoming;
        }
        break;
      }
      default:
        break;
    }
  }

  const snapshot: StatsSnapshot = {
    timestampMs,
    outboundBytes,
    inboundBytes,
    packetsLost,
    packetsReceived,
    framesDropped,
    framesReceived,
    freezeCount,
  };

  let packetLossRatio: number | null = fractionLost;
  let outboundBitrateBps: number | null = null;
  let inboundBitrateBps: number | null = null;
  let framesDroppedRatio: number | null = null;
  let freezeCountDelta: number | null = null;

  if (previous && timestampMs > previous.timestampMs) {
    const seconds = (timestampMs - previous.timestampMs) / 1000;
    outboundBitrateBps = Math.max(0, ((outboundBytes - previous.outboundBytes) * 8) / seconds);
    inboundBitrateBps = Math.max(0, ((inboundBytes - previous.inboundBytes) * 8) / seconds);
    const lostDelta = Math.max(0, packetsLost - previous.packetsLost);
    const receivedDelta = Math.max(0, packetsReceived - previous.packetsReceived);
    if (lostDelta + receivedDelta > 0) packetLossRatio = lostDelta / (lostDelta + receivedDelta);
    const droppedDelta = Math.max(0, framesDropped - previous.framesDropped);
    const framesDelta = Math.max(0, framesReceived - previous.framesReceived);
    if (droppedDelta + framesDelta > 0) framesDroppedRatio = droppedDelta / (droppedDelta + framesDelta);
    freezeCountDelta = Math.max(0, freezeCount - previous.freezeCount);
  } else if (packetsLost + packetsReceived > 0 && packetLossRatio === null) {
    packetLossRatio = packetsLost / (packetsLost + packetsReceived);
  }

  return {
    sample: {
      packetLossRatio,
      jitterMs,
      rttMs,
      availableOutgoingBitrateBps: availableOutgoing,
      outboundBitrateBps,
      inboundBitrateBps,
      framesDroppedRatio,
      freezeCountDelta,
    },
    snapshot,
    details: { qualityLimitationReason, availableIncomingBitrateBps: availableIncoming, candidatePairState },
  };
}

export type PeerConnectionLike = {
  getStats: () => Promise<unknown>;
};

export async function collectStats(
  pc: PeerConnectionLike,
  previous?: StatsSnapshot | null,
): Promise<NormalizedStats> {
  return normalizeStats(await pc.getStats(), previous);
}

/**
 * Monitor periódico por peer. Nunca sobrepõe coletas, engole erros de
 * getStats (peer fechando) e para limpo com stop(). Intervalo padrão 2 s:
 * rápido para reagir, leve para celular.
 */
export function createStatsMonitor(
  pc: PeerConnectionLike,
  opts: {
    intervalMs?: number;
    onSample: (stats: NormalizedStats) => void;
    onError?: (error: unknown) => void;
    setIntervalFn?: (cb: () => void, ms: number) => unknown;
    clearIntervalFn?: (handle: unknown) => void;
  },
): { stop: () => void } {
  let previous: StatsSnapshot | null = null;
  let inFlight = false;
  let stopped = false;
  const setFn = opts.setIntervalFn ?? ((cb, ms) => setInterval(cb, ms));
  const clearFn = opts.clearIntervalFn ?? ((h) => clearInterval(h as never));
  const tick = () => {
    if (stopped || inFlight) return;
    inFlight = true;
    collectStats(pc, previous)
      .then((stats) => {
        previous = stats.snapshot;
        if (!stopped) opts.onSample(stats);
      })
      .catch((error) => opts.onError?.(error))
      .finally(() => {
        inFlight = false;
      });
  };
  const handle = setFn(tick, opts.intervalMs ?? 2_000);
  return {
    stop: () => {
      stopped = true;
      clearFn(handle);
    },
  };
}

/* ------------------------------------------------- aplicar degrau no sender */

export type SenderLike = {
  getParameters: () => RTCRtpSendParameters;
  setParameters: (params: RTCRtpSendParameters) => Promise<void>;
  track?: { contentHint?: string } | null;
};

export type ApplyResult = { applied: boolean; warnings: string[] };

/**
 * Aplica o degrau de vídeo num RTCRtpSender. Tenta o conjunto completo
 * (bitrate/fps/escala/degradação/prioridade) e degrada a tentativa — nunca a
 * chamada — se o navegador rejeitar algum campo. Vídeo pausado usa
 * encoding.active=false (maxBitrate 0 é rejeitado por alguns navegadores).
 */
export async function applySenderQuality(
  sender: SenderLike,
  kind: TransmissionKind,
  level: number,
): Promise<ApplyResult> {
  const step = stepFor(kind, level);
  const profile = profileFor(kind);
  const warnings: string[] = [];
  try {
    if (sender.track) sender.track.contentHint = profile.contentHint;
  } catch {
    warnings.push("contentHint não suportado");
  }

  const attempts: Array<(params: RTCRtpSendParameters) => void> = [
    (params) => {
      params.degradationPreference = profile.degradationPreference;
      const encoding = ensureEncoding(params);
      encoding.active = !step.videoPaused;
      if (!step.videoPaused) {
        encoding.maxBitrate = step.videoBitrateBps;
        encoding.maxFramerate = step.maxFramerate;
        encoding.scaleResolutionDownBy = step.scaleResolutionDownBy;
      }
      // Facecam é coadjuvante: prioridade baixa protege áudio e principal.
      const priority = kind === "facecam" ? "low" : "medium";
      (encoding as { priority?: string }).priority = priority;
      (encoding as { networkPriority?: string }).networkPriority = priority;
    },
    (params) => {
      const encoding = ensureEncoding(params);
      encoding.active = !step.videoPaused;
      if (!step.videoPaused) {
        encoding.maxBitrate = step.videoBitrateBps;
        encoding.maxFramerate = step.maxFramerate;
        encoding.scaleResolutionDownBy = step.scaleResolutionDownBy;
      }
    },
    (params) => {
      const encoding = ensureEncoding(params);
      encoding.active = !step.videoPaused;
      if (!step.videoPaused) encoding.maxBitrate = step.videoBitrateBps;
    },
  ];
  return runAttempts(sender, attempts, warnings);
}

/**
 * Aplica o degrau de áudio: prioridade máxima e bitrate com piso garantido
 * pelo domínio — mesmo que quem chamou peça menos, nunca abaixo do piso.
 */
export async function applyAudioSenderQuality(
  sender: SenderLike,
  kind: TransmissionKind,
  level: number,
): Promise<ApplyResult> {
  const step = stepFor(kind, level);
  const maxBitrate = clampAudioBps(kind, step.audioBitrateBps);
  const attempts: Array<(params: RTCRtpSendParameters) => void> = [
    (params) => {
      const encoding = ensureEncoding(params);
      encoding.active = true;
      encoding.maxBitrate = maxBitrate;
      (encoding as { priority?: string }).priority = "high";
      (encoding as { networkPriority?: string }).networkPriority = "high";
    },
    (params) => {
      const encoding = ensureEncoding(params);
      encoding.active = true;
      encoding.maxBitrate = maxBitrate;
    },
  ];
  return runAttempts(sender, attempts, []);
}

function ensureEncoding(params: RTCRtpSendParameters): RTCRtpEncodingParameters {
  if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
  return params.encodings[0];
}

async function runAttempts(
  sender: SenderLike,
  attempts: Array<(params: RTCRtpSendParameters) => void>,
  warnings: string[],
): Promise<ApplyResult> {
  let lastError: unknown = null;
  for (const attempt of attempts) {
    try {
      const params = sender.getParameters();
      attempt(params);
      await sender.setParameters(params);
      return { applied: true, warnings };
    } catch (error) {
      lastError = error;
    }
  }
  warnings.push(`setParameters recusado: ${lastError instanceof Error ? lastError.message : "erro desconhecido"}`);
  return { applied: false, warnings };
}

/* ------------------------------------------------------------ Opus via SDP */

export type OpusPreferences = {
  maxAverageBitrateBps: number;
  stereo: boolean;
  /** DTX: silêncio quase não gasta banda (só voz). */
  dtx: boolean;
  /** FEC em banda: reconstrói pacotes perdidos — essencial em rede móvel. */
  fec?: boolean;
};

export function opusPreferencesFor(kind: TransmissionKind, level: number): OpusPreferences {
  const profile = profileFor(kind);
  const step = stepFor(kind, level);
  return {
    maxAverageBitrateBps: clampAudioBps(kind, step.audioBitrateBps),
    stereo: profile.audio.stereo,
    dtx: profile.audio.dtx,
    fec: true,
  };
}

/**
 * Ajusta a linha fmtp do Opus no SDP: useinbandfec (recuperação de perda),
 * usedtx, maxaveragebitrate, stereo/sprop-stereo e cbr=0 (bitrate variável
 * reage melhor a rede oscilante). Preserva os demais parâmetros e o estilo de
 * quebra de linha; sem Opus no SDP, devolve o texto intacto. Idempotente.
 *
 * Nota de integração: parâmetros fmtp descrevem o que o lado que gera o SDP
 * aceita receber — por isso aplicar em oferta E resposta. É otimização
 * opcional: se qualquer coisa falhar, usar o SDP original
 * (safeApplyOpusPreferences já faz isso).
 */
export function applyOpusPreferences(sdp: string, prefs: OpusPreferences): string {
  if (!sdp) return sdp;
  const eol = sdp.includes("\r\n") ? "\r\n" : "\n";
  const lines = sdp.split(/\r\n|\n/);
  const opusPayloads = new Set<string>();
  for (const line of lines) {
    const match = line.match(/^a=rtpmap:(\d+)\s+opus\/48000(?:\/\d+)?/i);
    if (match) opusPayloads.add(match[1]);
  }
  if (opusPayloads.size === 0) return sdp;

  const desired: Record<string, string> = {
    useinbandfec: prefs.fec === false ? "0" : "1",
    usedtx: prefs.dtx ? "1" : "0",
    maxaveragebitrate: String(Math.min(510_000, Math.max(16_000, Math.round(prefs.maxAverageBitrateBps)))),
    stereo: prefs.stereo ? "1" : "0",
    "sprop-stereo": prefs.stereo ? "1" : "0",
    cbr: "0",
  };

  const out: string[] = [];
  const seenFmtp = new Set<string>();
  for (const line of lines) {
    const fmtp = line.match(/^a=fmtp:(\d+)\s+(.*)$/);
    if (fmtp && opusPayloads.has(fmtp[1])) {
      seenFmtp.add(fmtp[1]);
      const params = new Map<string, string>();
      for (const part of fmtp[2].split(";")) {
        const trimmed = part.trim();
        if (!trimmed) continue;
        const eq = trimmed.indexOf("=");
        if (eq === -1) params.set(trimmed, "");
        else params.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
      }
      for (const [key, value] of Object.entries(desired)) params.set(key, value);
      const rendered = [...params.entries()]
        .map(([key, value]) => (value === "" ? key : `${key}=${value}`))
        .join(";");
      out.push(`a=fmtp:${fmtp[1]} ${rendered}`);
      continue;
    }
    out.push(line);
    const rtpmap = line.match(/^a=rtpmap:(\d+)\s+opus\/48000/i);
    if (rtpmap && !lines.some((l) => l.startsWith(`a=fmtp:${rtpmap[1]} `))) {
      const rendered = Object.entries(desired).map(([k, v]) => `${k}=${v}`).join(";");
      out.push(`a=fmtp:${rtpmap[1]} ${rendered}`);
      seenFmtp.add(rtpmap[1]);
    }
  }
  return out.join(eol);
}

export function safeApplyOpusPreferences(sdp: string, prefs: OpusPreferences): string {
  try {
    return applyOpusPreferences(sdp, prefs);
  } catch {
    return sdp;
  }
}

/* ----------------------------------------------------------- jitter buffer */

export type ReceiverLike = {
  jitterBufferTarget?: number | null;
  playoutDelayHint?: number | null;
};

/**
 * Alvo de buffer de reprodução: rede oscilando pede buffer maior (voz não
 * picota, à custa de um pouco de atraso); rede limpa pede buffer curto
 * (conversa natural). Áudio entre 60 e 300 ms; vídeo só quando há
 * congelamentos, para não atrasar a live à toa (null = não mexer).
 */
export function jitterBufferTargetMs(
  sample: MediaStatsSample,
  media: "audio" | "video",
): number | null {
  const jitter = sample.jitterMs ?? null;
  if (media === "video") {
    if ((sample.freezeCountDelta ?? 0) >= 2 || (jitter !== null && jitter > 60)) {
      return Math.min(500, Math.max(200, Math.round((jitter ?? 80) * 3)));
    }
    return null;
  }
  if (jitter === null) return 100;
  return Math.min(300, Math.max(60, Math.round(jitter * 2.5)));
}

/**
 * Aplica o alvo onde a API existir: jitterBufferTarget (ms, Chrome) e/ou
 * playoutDelayHint (segundos, Chrome). Feature-detect + try/catch por campo.
 */
export function applyReceiverJitterBuffer(
  receiver: ReceiverLike,
  targetMs: number | null,
): { applied: string[]; warnings: string[] } {
  const applied: string[] = [];
  const warnings: string[] = [];
  if (targetMs === null || !Number.isFinite(targetMs)) return { applied, warnings };
  const clamped = Math.min(4_000, Math.max(0, targetMs));
  if ("jitterBufferTarget" in receiver) {
    try {
      receiver.jitterBufferTarget = clamped;
      applied.push("jitterBufferTarget");
    } catch {
      warnings.push("jitterBufferTarget recusado");
    }
  }
  if ("playoutDelayHint" in receiver) {
    try {
      receiver.playoutDelayHint = clamped / 1000;
      applied.push("playoutDelayHint");
    } catch {
      warnings.push("playoutDelayHint recusado");
    }
  }
  return { applied, warnings };
}
