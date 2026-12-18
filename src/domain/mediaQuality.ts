/**
 * Qualidade adaptativa de mídia — domínio puro, sem WebRTC/DOM.
 *
 * Objetivo: nenhuma transmissão (jogo, tela/texto, câmera, facecam) travar
 * por causa de rede ou aparelho fraco, e o ÁUDIO nunca ser a primeira vítima.
 *
 * Regra dura (áudio prioritário):
 *  1. Ao degradar, o vídeo cai primeiro — vários degraus — antes de o áudio
 *     perder um único bps.
 *  2. O áudio só reduz nos últimos degraus e nunca abaixo do piso inteligível
 *     de cada perfil (voz: 24 kbps Opus mono; som de jogo/tela: 32 kbps).
 *  3. Se nem o vídeo mínimo couber, o vídeo pausa (degrau "só áudio") e o
 *     áudio continua no piso — nunca o contrário.
 *
 * Níveis: 0 = melhor qualidade … 5 = só áudio. "Cap" (teto) é o nível mínimo
 * permitido (número maior = qualidade menor) imposto por rede móvel, economia
 * de dados, aparelho fraco, nº de espectadores no mesh ou aba oculta. A
 * decisão adaptativa nunca sobe acima do cap.
 *
 * Integração (coordenador): a cada ~2 s, coletar estatísticas com
 * infra/mediaStats.ts, chamar `decideQuality` e aplicar o degrau retornado
 * com `applySenderQuality`/`applyAudioSenderQuality`. Ver relatório da frente.
 */

export type TransmissionKind = "game" | "screen" | "camera" | "facecam";

export type DegradationPreference =
  | "maintain-framerate"
  | "maintain-resolution"
  | "balanced";

/** Piso absoluto de áudio inteligível (Opus mono, voz). Nunca descer daqui. */
export const AUDIO_FLOOR_BPS = 24_000;

export type QualityStep = {
  /** 0 = melhor … 5 = só áudio. */
  level: number;
  label: string;
  width: number;
  height: number;
  maxFramerate: number;
  /** Teto de bitrate de vídeo por espectador (bps). 0 = vídeo pausado. */
  videoBitrateBps: number;
  scaleResolutionDownBy: number;
  /** Teto de bitrate de áudio por espectador (bps), sempre ≥ piso. */
  audioBitrateBps: number;
  videoPaused: boolean;
};

export type MediaProfile = {
  kind: TransmissionKind;
  label: string;
  /** O que preservar ao degradar: jogo=fps, tela/texto=nitidez, câmera=equilíbrio. */
  degradationPreference: DegradationPreference;
  /** MediaStreamTrack.contentHint sugerido na captura. */
  contentHint: "motion" | "detail" | "text";
  audio: {
    baseBps: number;
    floorBps: number;
    stereo: boolean;
    /** DTX (silêncio não gasta banda) só faz sentido para voz. */
    dtx: boolean;
  };
  steps: QualityStep[];
};

type StepSeed = [label: string, w: number, h: number, fps: number, videoBps: number, scale: number, audioBps: number];

function buildSteps(seeds: StepSeed[]): QualityStep[] {
  return seeds.map(([label, width, height, maxFramerate, videoBitrateBps, scale, audioBitrateBps], level) => ({
    level,
    label,
    width,
    height,
    maxFramerate,
    videoBitrateBps,
    scaleResolutionDownBy: scale,
    audioBitrateBps,
    videoPaused: videoBitrateBps === 0,
  }));
}

export const MEDIA_PROFILES: Record<TransmissionKind, MediaProfile> = {
  // Jogo: movimento manda. Cai a resolução antes do fps; fps só cede no fim.
  game: {
    kind: "game",
    label: "Jogo",
    degradationPreference: "maintain-framerate",
    contentHint: "motion",
    audio: { baseBps: 96_000, floorBps: 32_000, stereo: true, dtx: false },
    steps: buildSteps([
      ["1080p60", 1920, 1080, 60, 6_000_000, 1, 96_000],
      ["720p60", 1280, 720, 60, 3_500_000, 1.5, 96_000],
      ["540p60", 960, 540, 60, 2_000_000, 2, 96_000],
      ["480p30", 854, 480, 30, 1_000_000, 2.25, 64_000],
      ["360p24", 640, 360, 24, 500_000, 3, 48_000],
      ["Só áudio", 640, 360, 0, 0, 3, 40_000],
    ]),
  },
  // Tela/texto: nitidez manda. Cai o fps (texto parado não precisa de 30 fps)
  // e o bitrate antes de reduzir a resolução; escala só nos últimos degraus.
  screen: {
    kind: "screen",
    label: "Tela",
    degradationPreference: "maintain-resolution",
    contentHint: "text",
    audio: { baseBps: 64_000, floorBps: 32_000, stereo: true, dtx: false },
    steps: buildSteps([
      ["1080p30 nítida", 1920, 1080, 30, 4_500_000, 1, 64_000],
      ["1080p15 nítida", 1920, 1080, 15, 2_500_000, 1, 64_000],
      ["1080p10 econômica", 1920, 1080, 10, 1_500_000, 1, 64_000],
      ["720p10", 1280, 720, 10, 900_000, 1.5, 48_000],
      ["720p5", 1280, 720, 5, 450_000, 1.5, 40_000],
      ["Só áudio", 1280, 720, 0, 0, 1.5, 32_000],
    ]),
  },
  // Câmera: equilíbrio entre resolução e fps.
  camera: {
    kind: "camera",
    label: "Câmera",
    degradationPreference: "balanced",
    contentHint: "motion",
    audio: { baseBps: 40_000, floorBps: AUDIO_FLOOR_BPS, stereo: false, dtx: true },
    steps: buildSteps([
      ["720p30", 1280, 720, 30, 1_800_000, 1, 40_000],
      ["720p30 econômica", 1280, 720, 30, 1_200_000, 1, 40_000],
      ["480p30", 854, 480, 30, 800_000, 1.5, 40_000],
      ["360p24", 640, 360, 24, 400_000, 2, 32_000],
      ["240p15", 426, 240, 15, 200_000, 3, 28_000],
      ["Só áudio", 426, 240, 0, 0, 3, 24_000],
    ]),
  },
  // Facecam: coadjuvante leve ao lado da tela/jogo. Nasce pequena, é a
  // primeira a encolher/pausar quando a banda aperta — nunca rouba do áudio
  // nem da transmissão principal (ver allocateUploadBudget).
  facecam: {
    kind: "facecam",
    label: "Facecam",
    degradationPreference: "balanced",
    contentHint: "motion",
    audio: { baseBps: 40_000, floorBps: AUDIO_FLOOR_BPS, stereo: false, dtx: true },
    steps: buildSteps([
      ["480p30", 854, 480, 30, 700_000, 1, 40_000],
      ["360p30", 640, 360, 30, 450_000, 1.33, 40_000],
      ["360p24 econômica", 640, 360, 24, 300_000, 1.33, 40_000],
      ["240p15", 426, 240, 15, 180_000, 2, 32_000],
      ["180p12", 320, 180, 12, 100_000, 2.67, 28_000],
      ["Facecam pausada", 320, 180, 0, 0, 2.67, 24_000],
    ]),
  },
};

export const MAX_LEVEL = 5;

export function profileFor(kind: TransmissionKind): MediaProfile {
  return MEDIA_PROFILES[kind];
}

export function stepFor(kind: TransmissionKind, level: number): QualityStep {
  const steps = MEDIA_PROFILES[kind].steps;
  return steps[Math.min(MAX_LEVEL, Math.max(0, Math.round(level)))];
}

/** Áudio nunca abaixo do piso do perfil (e nunca abaixo do piso absoluto). */
export function clampAudioBps(kind: TransmissionKind, requestedBps: number): number {
  const floor = Math.max(AUDIO_FLOOR_BPS, MEDIA_PROFILES[kind].audio.floorBps);
  if (!Number.isFinite(requestedBps)) return MEDIA_PROFILES[kind].audio.baseBps;
  return Math.max(floor, Math.round(requestedBps));
}

/* ------------------------------------------------------- dicas de ambiente */

export type NetworkHint = {
  /** navigator.connection.effectiveType: "slow-2g" | "2g" | "3g" | "4g". */
  effectiveType?: string | null;
  /** navigator.connection.downlink (Mbps, estimativa do navegador). */
  downlinkMbps?: number | null;
  /** navigator.connection.rtt (ms). */
  rttMs?: number | null;
  /** navigator.connection.saveData — economia de dados ligada. */
  saveData?: boolean | null;
  /** navigator.connection.type: "cellular" | "wifi" | … (nem sempre existe). */
  type?: string | null;
};

export type DeviceHint = {
  /** navigator.hardwareConcurrency. */
  hardwareConcurrency?: number | null;
  /** navigator.deviceMemory (GB, Chrome/Android). */
  deviceMemoryGb?: number | null;
};

/** Lê as dicas do navegador quando existirem; fora do navegador, tudo nulo. */
export function readEnvironmentHints(
  nav: {
    connection?: NetworkHint & { downlink?: number; rtt?: number };
    hardwareConcurrency?: number;
    deviceMemory?: number;
  } = typeof navigator !== "undefined" ? (navigator as never) : {},
): { network: NetworkHint; device: DeviceHint } {
  const c = nav.connection;
  return {
    network: {
      effectiveType: c?.effectiveType ?? null,
      downlinkMbps: c?.downlinkMbps ?? c?.downlink ?? null,
      rttMs: c?.rttMs ?? c?.rtt ?? null,
      saveData: c?.saveData ?? null,
      type: c?.type ?? null,
    },
    device: {
      hardwareConcurrency: nav.hardwareConcurrency ?? null,
      deviceMemoryGb: nav.deviceMemory ?? null,
    },
  };
}

function isWeakDevice(device: DeviceHint): "fraco" | "modesto" | null {
  const cores = device.hardwareConcurrency ?? null;
  const mem = device.deviceMemoryGb ?? null;
  if ((cores !== null && cores <= 2) || (mem !== null && mem <= 2)) return "fraco";
  if ((cores !== null && cores <= 4) || (mem !== null && mem <= 4)) return "modesto";
  return null;
}

/**
 * Teto imposto pelo mesh: no caminho direto cada espectador é uma cópia no
 * upload de quem transmite. Com estimativa de uplink, escolhe o melhor degrau
 * que cabe em 85% do uplink dividido pelos espectadores (áudio reservado
 * primeiro). Sem estimativa, usa degraus por contagem, alinhados a
 * domain/live.ts (audienceQuality).
 */
export function meshCapLevel(
  kind: TransmissionKind,
  viewers: number,
  availableUplinkBps?: number | null,
): number {
  const audience = Math.max(1, Math.floor(viewers) || 1);
  if (audience <= 1) return 0;
  if (availableUplinkBps && Number.isFinite(availableUplinkBps) && availableUplinkBps > 0) {
    const perViewer = (availableUplinkBps * 0.85) / audience;
    for (const step of MEDIA_PROFILES[kind].steps) {
      if (step.videoBitrateBps + step.audioBitrateBps <= perViewer) return step.level;
    }
    return MAX_LEVEL;
  }
  const heavy = kind === "game" || kind === "screen";
  if (audience <= 2) return heavy || kind === "camera" ? 1 : 0;
  if (audience <= 4) return heavy ? 2 : 1;
  if (audience <= 8) return heavy ? 3 : 2;
  return heavy ? 4 : 3;
}

/**
 * Teto quando a aba/app está oculta (quem transmite): poupa CPU/bateria sem
 * derrubar a live. Facecam pausa primeiro; câmera encolhe; jogo/tela reduzem
 * fps/bitrate mas continuam. Quem só assiste não usa este teto no envio.
 */
export function hiddenCapLevel(kind: TransmissionKind, hidden: boolean): number {
  if (!hidden) return 0;
  return { game: 3, screen: 3, camera: 4, facecam: MAX_LEVEL }[kind];
}

export type InitialQuality = {
  /** Degrau para começar (conservador; sobe com histerese se a rede aguentar). */
  level: number;
  /** Teto duro: nunca subir acima disto (número menor = qualidade maior). */
  hardCapLevel: number;
  reasons: string[];
};

/**
 * Qualidade inicial por rede/aparelho/espectadores. Começar um degrau abaixo
 * e subir é invisível; começar alto e travar nos primeiros segundos, não.
 * Economia de dados e rede 2G/3G viram teto duro; downlink estimado e rede
 * desconhecida só afetam o ponto de partida (a medição real decide depois).
 */
export function initialQuality(
  kind: TransmissionKind,
  opts: {
    network?: NetworkHint;
    device?: DeviceHint;
    viewers?: number;
    availableUplinkBps?: number | null;
    hidden?: boolean;
  } = {},
): InitialQuality {
  const network = opts.network ?? {};
  const reasons: string[] = [];
  let hardCap = 0;
  let start = 0;
  const heavy = kind === "game" || kind === "screen";

  if (network.saveData) {
    hardCap = Math.max(hardCap, 3);
    reasons.push("Economia de dados ligada: qualidade reduzida para gastar menos internet.");
  }
  const effective = network.effectiveType?.toLowerCase();
  if (effective === "slow-2g" || effective === "2g") {
    hardCap = Math.max(hardCap, 4);
    reasons.push("Rede móvel muito lenta: vídeo mínimo, áudio protegido.");
  } else if (effective === "3g") {
    hardCap = Math.max(hardCap, heavy ? 3 : 2);
    reasons.push("Rede móvel lenta (3G): começando em qualidade reduzida.");
  } else if (effective === "4g" || effective === "5g") {
    const down = network.downlinkMbps ?? null;
    if (down !== null && down < 1.5) start = Math.max(start, 3);
    else if (down !== null && down < 4) start = Math.max(start, heavy ? 2 : 1);
    else if (down !== null && down < 8 && heavy) start = Math.max(start, 1);
    if (start > 0) reasons.push("Velocidade estimada da rede é modesta: começando um degrau abaixo.");
  } else if (!effective && network.downlinkMbps == null) {
    // Sem Network Information API (Safari/Firefox): cautela só no pesado.
    if (heavy) {
      start = Math.max(start, 1);
      reasons.push("Rede desconhecida: começando um degrau abaixo e subindo se estiver boa.");
    }
  }
  if (network.type === "cellular" && heavy) {
    start = Math.max(start, 1);
    reasons.push("Rede móvel: começando com cautela para não travar.");
  }

  const weak = isWeakDevice(opts.device ?? {});
  if (weak === "fraco") {
    hardCap = Math.max(hardCap, heavy ? 3 : 2);
    reasons.push("Aparelho com pouca força: resolução reduzida para não esquentar nem travar.");
  } else if (weak === "modesto" && heavy) {
    hardCap = Math.max(hardCap, 1);
    reasons.push("Aparelho modesto: evitando a qualidade máxima.");
  }

  const meshCap = meshCapLevel(kind, opts.viewers ?? 1, opts.availableUplinkBps);
  if (meshCap > 0) {
    hardCap = Math.max(hardCap, meshCap);
    reasons.push("Vários espectadores: qualidade por pessoa reduzida para a live não travar.");
  }
  const hiddenCap = hiddenCapLevel(kind, opts.hidden ?? false);
  if (hiddenCap > 0) {
    hardCap = Math.max(hardCap, hiddenCap);
    reasons.push("App em segundo plano: vídeo reduzido, áudio continua.");
  }

  return { level: Math.min(MAX_LEVEL, Math.max(start, hardCap)), hardCapLevel: hardCap, reasons };
}

/* ------------------------------------------------------------ avaliação */

export type MediaStatsSample = {
  /** Fração de pacotes perdidos no intervalo (0–1). */
  packetLossRatio?: number | null;
  jitterMs?: number | null;
  rttMs?: number | null;
  /** candidate-pair.availableOutgoingBitrate (bps), quando o navegador expõe. */
  availableOutgoingBitrateBps?: number | null;
  outboundBitrateBps?: number | null;
  inboundBitrateBps?: number | null;
  /** Fração de quadros descartados no intervalo (0–1). */
  framesDroppedRatio?: number | null;
  /** Congelamentos de vídeo no intervalo. */
  freezeCountDelta?: number | null;
};

export type ConnectionLevel = "boa" | "oscilando" | "fraca" | "critica";

export type ConnectionAssessment = {
  level: ConnectionLevel;
  /** 0 = boa … 3 = crítica. */
  severity: 0 | 1 | 2 | 3;
  score: number;
  /** Explicações simples em português, sem jargão. */
  reasons: string[];
};

function severityOf(value: number | null | undefined, limits: [number, number, number]): number {
  if (value === null || value === undefined || !Number.isFinite(value)) return 0;
  if (value <= limits[0]) return 0;
  if (value <= limits[1]) return 1;
  if (value <= limits[2]) return 2;
  return 3;
}

/**
 * Avalia uma amostra. Limiares pensados para voz ao vivo: perda >3% já
 * picota o áudio, jitter >50 ms força o buffer a crescer (atraso), RTT
 * >300 ms quebra a conversa. `requiredBps` é o total que o degrau atual
 * exige (vídeo+áudio × espectadores); sem ele, o bitrate disponível não
 * entra na conta.
 */
export function assessConnection(
  sample: MediaStatsSample,
  opts: { requiredBps?: number | null } = {},
): ConnectionAssessment {
  const parts: Array<{ severity: number; reason: string }> = [];
  const add = (severity: number, reason: string) => {
    if (severity > 0) parts.push({ severity, reason });
  };

  add(severityOf(sample.packetLossRatio, [0.01, 0.03, 0.08]), "A rede está perdendo dados no caminho.");
  add(severityOf(sample.jitterMs, [30, 50, 90]), "A rede está oscilando, o que pode picotar a voz.");
  add(severityOf(sample.rttMs, [150, 300, 500]), "O atraso da conexão está alto.");
  add(severityOf(sample.framesDroppedRatio, [0.02, 0.05, 0.12]), "O aparelho não está dando conta do vídeo.");
  if ((sample.freezeCountDelta ?? 0) >= 3) add(2, "O vídeo congelou algumas vezes.");

  const available = sample.availableOutgoingBitrateBps ?? null;
  const required = opts.requiredBps ?? null;
  if (available !== null && required !== null && required > 0 && available > 0) {
    const ratio = available / required;
    add(ratio >= 1.3 ? 0 : ratio >= 1 ? 1 : ratio >= 0.7 ? 2 : 3,
      "A velocidade de envio não acompanha a qualidade atual.");
  }

  let severity = parts.reduce((max, p) => Math.max(max, p.severity), 0);
  // Dois problemas sérios ao mesmo tempo = crítica, mesmo sem um extremo.
  if (parts.filter((p) => p.severity >= 2).length >= 2) severity = Math.min(3, severity + 1);
  const score = Math.max(0, 100 - parts.reduce((sum, p) => sum + p.severity * 18, 0));
  const level: ConnectionLevel =
    severity === 0 ? "boa" : severity === 1 ? "oscilando" : severity === 2 ? "fraca" : "critica";
  return {
    level,
    severity: severity as ConnectionAssessment["severity"],
    score,
    reasons: parts.sort((a, b) => b.severity - a.severity).map((p) => p.reason),
  };
}

/* ------------------------------------------------------ decisão adaptativa */

export type AdaptiveState = {
  level: number;
  goodStreak: number;
  badStreak: number;
  lastChangeAtMs: number;
};

export function createAdaptiveState(level: number, nowMs = 0): AdaptiveState {
  return { level: Math.min(MAX_LEVEL, Math.max(0, Math.round(level))), goodStreak: 0, badStreak: 0, lastChangeAtMs: nowMs };
}

export type QualityDecision = {
  state: AdaptiveState;
  level: number;
  step: QualityStep;
  action: "manter" | "reduzir" | "aumentar" | "pausar-video" | "retomar-video";
  assessment: ConnectionAssessment;
  hardCapLevel: number;
  /** Upload total estimado neste degrau (vídeo+áudio × espectadores). */
  estimatedUploadBps: number;
  /** true se nem o piso de áudio cabe no uplink estimado (manter o piso mesmo assim). */
  audioAtRisk: boolean;
  reason: string;
};

/** Amostras boas seguidas para subir um degrau (subir é lento de propósito). */
export const GOOD_SAMPLES_TO_UPGRADE = 4;
/** Amostras ruins (não críticas) seguidas para descer um degrau. */
export const BAD_SAMPLES_TO_DOWNGRADE = 2;
export const UPGRADE_COOLDOWN_MS = 10_000;
export const DOWNGRADE_COOLDOWN_MS = 3_000;

/** Melhor degrau cujo vídeo+áudio cabe no orçamento por espectador. */
export function levelForBudget(kind: TransmissionKind, perViewerBudgetBps: number): number {
  for (const step of MEDIA_PROFILES[kind].steps) {
    if (step.videoBitrateBps + step.audioBitrateBps <= perViewerBudgetBps) return step.level;
  }
  return MAX_LEVEL;
}

/**
 * Um passo da adaptação, com histerese para não oscilar:
 *  - crítica ou orçamento estourado: desce já (até 2 degraus; direto a
 *    "só áudio" se nem o vídeo mínimo couber);
 *  - fraca: desce 1 degrau após 2 amostras seguidas e 3 s desde a última troca;
 *  - oscilando: mantém (não persegue ruído);
 *  - boa: sobe 1 degrau após 4 amostras boas seguidas, 10 s de calma e —
 *    quando o uplink é conhecido — folga de 25% para o degrau de cima.
 * Teto duro (economia de dados, mesh, aparelho fraco, aba oculta) é aplicado
 * na hora, sem esperar amostra ruim.
 */
export function decideQuality(
  state: AdaptiveState,
  input: {
    kind: TransmissionKind;
    sample: MediaStatsSample;
    nowMs: number;
    viewers?: number;
    network?: NetworkHint;
    device?: DeviceHint;
    hidden?: boolean;
  },
): QualityDecision {
  const { kind, sample, nowMs } = input;
  const viewers = Math.max(1, Math.floor(input.viewers ?? 1) || 1);
  const current = stepFor(kind, state.level);
  const requiredBps = (current.videoBitrateBps + current.audioBitrateBps) * viewers;
  const assessment = assessConnection(sample, { requiredBps });
  const hardCapLevel = initialQuality(kind, {
    network: input.network,
    device: input.device,
    viewers,
    hidden: input.hidden,
    // Uplink medido não vira teto duro aqui: ele já entra via orçamento abaixo
    // e pode melhorar; teto de mesh sem uplink continua valendo.
  }).hardCapLevel;

  const available = sample.availableOutgoingBitrateBps ?? null;
  const perViewerBudget = available !== null && available > 0 ? (available * 0.85) / viewers : null;
  const budgetLevel = perViewerBudget !== null ? levelForBudget(kind, perViewerBudget) : null;
  const audioAtRisk =
    perViewerBudget !== null && perViewerBudget < clampAudioBps(kind, current.audioBitrateBps);

  const finish = (
    level: number,
    action: QualityDecision["action"],
    reason: string,
    streaks: { goodStreak: number; badStreak: number },
    changed: boolean,
  ): QualityDecision => {
    const step = stepFor(kind, level);
    return {
      state: {
        level,
        goodStreak: streaks.goodStreak,
        badStreak: streaks.badStreak,
        lastChangeAtMs: changed ? nowMs : state.lastChangeAtMs,
      },
      level,
      step,
      action:
        action === "reduzir" && step.videoPaused
          ? "pausar-video"
          : action === "aumentar" && current.videoPaused && !step.videoPaused
            ? "retomar-video"
            : action,
      assessment,
      hardCapLevel,
      estimatedUploadBps: (step.videoBitrateBps + step.audioBitrateBps) * viewers,
      audioAtRisk,
      reason,
    };
  };

  // Teto duro apertou (entrou gente, ligou economia de dados, ocultou a aba).
  if (state.level < hardCapLevel) {
    return finish(hardCapLevel, "reduzir",
      "Qualidade reduzida para proteger a conexão (espectadores, economia de dados ou segundo plano).",
      { goodStreak: 0, badStreak: 0 }, true);
  }

  const sinceChange = nowMs - state.lastChangeAtMs;
  const budgetForcesDrop = budgetLevel !== null && budgetLevel > state.level;

  if (assessment.severity === 3 || (budgetForcesDrop && budgetLevel >= state.level + 2)) {
    // Crítica desce 2 degraus de uma vez (subir depois é lento, com
    // histerese); se o orçamento medido diz que 1 degrau basta, respeita.
    // Se nem o vídeo mínimo cabe no orçamento, pausa o vídeo de uma vez
    // (só áudio): o áudio nunca espera o vídeo.
    const finalTarget =
      budgetLevel === MAX_LEVEL
        ? MAX_LEVEL
        : budgetLevel !== null && budgetLevel <= state.level + 1
          ? Math.max(state.level + 1, budgetLevel)
          : Math.min(MAX_LEVEL, Math.max(state.level + 2, budgetLevel ?? 0));
    if (finalTarget > state.level) {
      return finish(finalTarget, "reduzir",
        assessment.reasons[0] ?? "Conexão crítica: reduzindo o vídeo para proteger o áudio.",
        { goodStreak: 0, badStreak: 0 }, true);
    }
    return finish(state.level, "manter", "Já está no mínimo: só o áudio, protegido.",
      { goodStreak: 0, badStreak: 0 }, false);
  }

  if (assessment.severity === 2 || budgetForcesDrop) {
    const badStreak = state.badStreak + 1;
    if (badStreak >= BAD_SAMPLES_TO_DOWNGRADE && sinceChange >= DOWNGRADE_COOLDOWN_MS && state.level < MAX_LEVEL) {
      const target = Math.min(MAX_LEVEL, Math.max(state.level + 1, budgetLevel ?? 0));
      return finish(target, "reduzir",
        assessment.reasons[0] ?? "Reduzindo um degrau para a transmissão não travar.",
        { goodStreak: 0, badStreak: 0 }, true);
    }
    return finish(state.level, "manter",
      "Conexão fraca nesta amostra; aguardando confirmação antes de reduzir.",
      { goodStreak: 0, badStreak }, false);
  }

  if (assessment.severity === 1) {
    return finish(state.level, "manter",
      assessment.reasons[0] ?? "Conexão oscilando; mantendo a qualidade.",
      { goodStreak: 0, badStreak: 0 }, false);
  }

  // Boa: subir devagar, um degrau por vez, com folga comprovada.
  const goodStreak = state.goodStreak + 1;
  const candidate = state.level - 1;
  if (candidate >= hardCapLevel && goodStreak >= GOOD_SAMPLES_TO_UPGRADE && sinceChange >= UPGRADE_COOLDOWN_MS) {
    const up = stepFor(kind, candidate);
    const needed = (up.videoBitrateBps + up.audioBitrateBps) * viewers;
    if (available === null || available >= needed * 1.25) {
      return finish(candidate, "aumentar", "Conexão boa e estável: subindo um degrau.",
        { goodStreak: 0, badStreak: 0 }, true);
    }
    return finish(state.level, "manter", "Conexão boa, mas sem folga para subir a qualidade.",
      { goodStreak, badStreak: 0 }, false);
  }
  return finish(state.level, "manter",
    state.level <= hardCapLevel ? "Na melhor qualidade permitida para esta rede/aparelho." : "Conexão boa; mantendo e observando antes de subir.",
    { goodStreak, badStreak: 0 }, false);
}

/* ------------------------------------------- orçamento com facecam junto */

export type UploadAllocation = {
  mainLevel: number;
  facecamLevel: number | null;
  audioBps: number;
  mainVideoBps: number;
  facecamVideoBps: number;
  estimatedUploadBps: number;
  audioAtRisk: boolean;
  reason: string;
};

/**
 * Divide o uplink entre transmissão principal + facecam (+ espectadores).
 * Ordem de proteção: 1) áudio, 2) transmissão principal, 3) facecam.
 * A facecam fica com no máximo ~18% do que sobra depois do áudio e é a
 * primeira a pausar; a principal só pausa se nem ela couber.
 */
export function allocateUploadBudget(input: {
  mainKind: Exclude<TransmissionKind, "facecam">;
  withFacecam: boolean;
  viewers?: number;
  availableUplinkBps?: number | null;
}): UploadAllocation {
  const viewers = Math.max(1, Math.floor(input.viewers ?? 1) || 1);
  const available = input.availableUplinkBps ?? null;
  if (available === null || !(available > 0)) {
    const main = stepFor(input.mainKind, 1);
    const face = input.withFacecam ? stepFor("facecam", 2) : null;
    return {
      mainLevel: main.level,
      facecamLevel: face?.level ?? null,
      audioBps: main.audioBitrateBps,
      mainVideoBps: main.videoBitrateBps,
      facecamVideoBps: face?.videoBitrateBps ?? 0,
      estimatedUploadBps: (main.audioBitrateBps + main.videoBitrateBps + (face?.videoBitrateBps ?? 0)) * viewers,
      audioAtRisk: false,
      reason: "Uplink desconhecido: degraus conservadores até a primeira medição.",
    };
  }

  const perViewer = (available * 0.85) / viewers;
  const audioBps = clampAudioBps(input.mainKind, MEDIA_PROFILES[input.mainKind].audio.baseBps);
  const audioAtRisk = perViewer < audioBps;
  const afterAudio = Math.max(0, perViewer - Math.min(audioBps, perViewer));
  const facecamShare = input.withFacecam ? afterAudio * 0.18 : 0;

  const bestLevelFor = (kind: TransmissionKind, share: number) => {
    for (const step of MEDIA_PROFILES[kind].steps) {
      if (step.videoBitrateBps <= share) return step.level;
    }
    return MAX_LEVEL;
  };
  // Facecam: melhor degrau na fatia dela; se nem o mínimo couber, pausa (5)
  // e a fatia dela volta inteira para a transmissão principal.
  let facecamLevel: number | null = null;
  if (input.withFacecam) facecamLevel = bestLevelFor("facecam", facecamShare);
  const mainShare = facecamLevel === MAX_LEVEL ? afterAudio : afterAudio - facecamShare;
  const mainLevel = bestLevelFor(input.mainKind, mainShare);
  const mainVideoBps = stepFor(input.mainKind, mainLevel).videoBitrateBps;
  const facecamVideoBps = facecamLevel === null ? 0 : stepFor("facecam", facecamLevel).videoBitrateBps;
  return {
    mainLevel,
    facecamLevel,
    audioBps,
    mainVideoBps,
    facecamVideoBps,
    estimatedUploadBps: (audioBps + mainVideoBps + facecamVideoBps) * viewers,
    audioAtRisk,
    reason: audioAtRisk
      ? "Uplink abaixo até do piso de áudio: vídeo pausado e áudio mantido no piso."
      : facecamLevel === MAX_LEVEL && input.withFacecam
        ? "Facecam pausada para proteger o áudio e a transmissão principal."
        : "Orçamento dividido com áudio reservado primeiro.",
  };
}

/** Constraints de captura coerentes com o degrau (getUserMedia/getDisplayMedia). */
export function captureConstraintsFor(kind: TransmissionKind, level: number) {
  const step = stepFor(kind, level);
  return {
    width: { ideal: step.width, max: step.width },
    height: { ideal: step.height, max: step.height },
    frameRate: { ideal: Math.max(1, step.maxFramerate), max: Math.max(1, step.maxFramerate) },
    contentHint: MEDIA_PROFILES[kind].contentHint,
  };
}
