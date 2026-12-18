import { describe, expect, it } from "vitest";
import {
  AUDIO_FLOOR_BPS,
  MEDIA_PROFILES,
  allocateUploadBudget,
  assessConnection,
  captureConstraintsFor,
  clampAudioBps,
  createAdaptiveState,
  decideQuality,
  hiddenCapLevel,
  initialQuality,
  meshCapLevel,
  readEnvironmentHints,
  stepFor,
  type TransmissionKind,
} from "./mediaQuality";

const KINDS: TransmissionKind[] = ["game", "screen", "camera", "facecam"];
const GOOD = { packetLossRatio: 0, jitterMs: 8, rttMs: 60 };
const WEAK = { packetLossRatio: 0.05, jitterMs: 40, rttMs: 200 };
const CRITICAL = { packetLossRatio: 0.15, jitterMs: 120, rttMs: 700 };

describe("perfis por tipo de transmissão", () => {
  it("jogo preserva fps, tela preserva nitidez, câmera/facecam equilibram", () => {
    expect(MEDIA_PROFILES.game.degradationPreference).toBe("maintain-framerate");
    expect(MEDIA_PROFILES.screen.degradationPreference).toBe("maintain-resolution");
    expect(MEDIA_PROFILES.camera.degradationPreference).toBe("balanced");
    expect(MEDIA_PROFILES.facecam.degradationPreference).toBe("balanced");
    // Jogo: fps só cai depois de dois degraus de resolução.
    expect(stepFor("game", 2).maxFramerate).toBe(60);
    expect(stepFor("game", 2).height).toBeLessThan(stepFor("game", 0).height);
    // Tela: resolução cheia nos três primeiros degraus, fps cai primeiro.
    expect(stepFor("screen", 2).height).toBe(1080);
    expect(stepFor("screen", 2).maxFramerate).toBeLessThan(stepFor("screen", 0).maxFramerate);
    // Facecam nasce leve, bem abaixo da transmissão principal.
    expect(stepFor("facecam", 0).videoBitrateBps).toBeLessThan(stepFor("game", 0).videoBitrateBps / 4);
  });

  it("regra dura: vídeo degrada primeiro, áudio só no fim e nunca abaixo do piso", () => {
    for (const kind of KINDS) {
      const steps = MEDIA_PROFILES[kind].steps;
      expect(steps).toHaveLength(6);
      for (const step of steps) {
        expect(step.audioBitrateBps).toBeGreaterThanOrEqual(
          Math.max(AUDIO_FLOOR_BPS, MEDIA_PROFILES[kind].audio.floorBps),
        );
      }
      // Primeiros dois degraus de queda: áudio intacto, vídeo já caiu muito.
      expect(steps[1].audioBitrateBps).toBe(steps[0].audioBitrateBps);
      expect(steps[2].audioBitrateBps).toBe(steps[0].audioBitrateBps);
      expect(steps[2].videoBitrateBps).toBeLessThan(steps[0].videoBitrateBps * 0.55);
      // Último degrau: vídeo pausado, áudio ainda inteligível.
      expect(steps[5].videoPaused).toBe(true);
      expect(steps[5].audioBitrateBps).toBeGreaterThanOrEqual(AUDIO_FLOOR_BPS);
      // Bitrate de vídeo é monotonicamente decrescente.
      for (let i = 1; i < steps.length; i++) {
        expect(steps[i].videoBitrateBps).toBeLessThan(steps[i - 1].videoBitrateBps);
        expect(steps[i].audioBitrateBps).toBeLessThanOrEqual(steps[i - 1].audioBitrateBps);
      }
    }
    expect(clampAudioBps("camera", 4_000)).toBe(AUDIO_FLOOR_BPS);
    expect(clampAudioBps("game", 4_000)).toBe(32_000);
    expect(clampAudioBps("camera", Number.NaN)).toBe(40_000);
  });
});

describe("qualidade inicial por rede e aparelho", () => {
  it("economia de dados e 2G/3G viram teto duro", () => {
    expect(initialQuality("game", { network: { saveData: true } }).hardCapLevel).toBe(3);
    expect(initialQuality("camera", { network: { effectiveType: "2g" } }).level).toBe(4);
    expect(initialQuality("screen", { network: { effectiveType: "3g" } }).hardCapLevel).toBe(3);
    expect(initialQuality("facecam", { network: { effectiveType: "3g" } }).hardCapLevel).toBe(2);
  });

  it("rede boa e aparelho forte começam no topo; rede desconhecida, um degrau abaixo no pesado", () => {
    const good = initialQuality("game", {
      network: { effectiveType: "4g", downlinkMbps: 50 },
      device: { hardwareConcurrency: 8, deviceMemoryGb: 8 },
    });
    expect(good.level).toBe(0);
    expect(initialQuality("game", {}).level).toBe(1);
    expect(initialQuality("camera", {}).level).toBe(0);
    // Downlink modesto só afeta o começo, não vira teto.
    const modest = initialQuality("game", { network: { effectiveType: "4g", downlinkMbps: 3 } });
    expect(modest.level).toBe(2);
    expect(modest.hardCapLevel).toBe(0);
  });

  it("aparelho fraco limita a resolução mesmo com rede boa", () => {
    const weak = initialQuality("screen", {
      network: { effectiveType: "4g", downlinkMbps: 50 },
      device: { hardwareConcurrency: 2, deviceMemoryGb: 2 },
    });
    expect(weak.hardCapLevel).toBe(3);
    expect(weak.reasons.join(" ")).toMatch(/Aparelho/);
  });

  it("readEnvironmentHints tolera navegador sem as APIs", () => {
    expect(readEnvironmentHints({}).network.effectiveType).toBeNull();
    const hints = readEnvironmentHints({
      connection: { effectiveType: "4g", downlink: 10, rtt: 80, saveData: true },
      hardwareConcurrency: 4,
      deviceMemory: 4,
    });
    expect(hints.network).toMatchObject({ effectiveType: "4g", downlinkMbps: 10, saveData: true });
    expect(hints.device.hardwareConcurrency).toBe(4);
  });
});

describe("teto do mesh por espectadores", () => {
  it("sem uplink medido, degraus por contagem", () => {
    expect(meshCapLevel("game", 1)).toBe(0);
    expect(meshCapLevel("game", 2)).toBe(1);
    expect(meshCapLevel("game", 4)).toBe(2);
    expect(meshCapLevel("game", 8)).toBe(3);
    expect(meshCapLevel("game", 12)).toBe(4);
    expect(meshCapLevel("facecam", 2)).toBe(0);
  });

  it("com uplink medido, cabe em 85% dividido pelos espectadores com áudio reservado", () => {
    // 10 Mbps para 4 espectadores: 2,125 Mbps por pessoa → 540p60 (2M+80k).
    expect(meshCapLevel("game", 4, 10_000_000)).toBe(2);
    // Uplink minúsculo: só áudio, nunca abaixo do piso.
    expect(meshCapLevel("camera", 8, 200_000)).toBe(5);
  });

  it("aba oculta: facecam pausa primeiro, principal reduz mas continua", () => {
    expect(hiddenCapLevel("facecam", true)).toBe(5);
    expect(hiddenCapLevel("game", true)).toBe(3);
    expect(hiddenCapLevel("game", false)).toBe(0);
  });
});

describe("avaliação da conexão", () => {
  it("classifica boa/oscilando/fraca/crítica com motivos em português simples", () => {
    expect(assessConnection(GOOD).level).toBe("boa");
    expect(assessConnection({ jitterMs: 45 }).level).toBe("oscilando");
    expect(assessConnection(WEAK).level).toBe("fraca");
    const critical = assessConnection(CRITICAL);
    expect(critical.level).toBe("critica");
    expect(critical.reasons.length).toBeGreaterThan(0);
    expect(critical.reasons.join(" ")).not.toMatch(/jitter|packet|RTT/i);
  });

  it("bitrate disponível abaixo do necessário pesa na avaliação", () => {
    const sample = { ...GOOD, availableOutgoingBitrateBps: 500_000 };
    expect(assessConnection(sample, { requiredBps: 3_000_000 }).severity).toBe(3);
    expect(assessConnection(sample, { requiredBps: 300_000 }).severity).toBe(0);
    // Sem requiredBps, não inventa problema.
    expect(assessConnection(sample).severity).toBe(0);
  });

  it("amostra vazia não é tratada como problema", () => {
    expect(assessConnection({}).level).toBe("boa");
    expect(assessConnection({ packetLossRatio: null, jitterMs: null }).score).toBe(100);
  });
});

describe("decisão adaptativa com histerese", () => {
  it("crítica desce já, até 2 degraus, protegendo o áudio", () => {
    const d = decideQuality(createAdaptiveState(0, 0), { kind: "game", sample: CRITICAL, nowMs: 2_000 });
    expect(d.action).toBe("reduzir");
    expect(d.level).toBe(2);
    expect(d.step.audioBitrateBps).toBe(stepFor("game", 0).audioBitrateBps);
  });

  it("fraca exige 2 amostras seguidas e respeita o cooldown (não oscila)", () => {
    let state = createAdaptiveState(1, 0);
    const first = decideQuality(state, { kind: "camera", sample: WEAK, nowMs: 5_000 });
    expect(first.action).toBe("manter");
    state = first.state;
    const second = decideQuality(state, { kind: "camera", sample: WEAK, nowMs: 7_000 });
    expect(second.action).toBe("reduzir");
    expect(second.level).toBe(2);
    // Amostra fraca logo depois da troca não desce de novo (cooldown).
    const third = decideQuality(second.state, { kind: "camera", sample: WEAK, nowMs: 8_000 });
    const fourth = decideQuality(third.state, { kind: "camera", sample: WEAK, nowMs: 9_000 });
    expect(fourth.action).toBe("manter");
    expect(fourth.level).toBe(2);
  });

  it("oscilando mantém; boa sobe um degrau só após 4 amostras e 10 s de calma", () => {
    let state = createAdaptiveState(2, 0);
    const wobble = decideQuality(state, { kind: "screen", sample: { jitterMs: 45 }, nowMs: 20_000 });
    expect(wobble.action).toBe("manter");
    state = wobble.state;
    for (let i = 1; i <= 3; i++) {
      const d = decideQuality(state, { kind: "screen", sample: GOOD, nowMs: 20_000 + i * 2_000 });
      expect(d.action).toBe("manter");
      state = d.state;
    }
    const up = decideQuality(state, { kind: "screen", sample: GOOD, nowMs: 30_000 });
    expect(up.action).toBe("aumentar");
    expect(up.level).toBe(1);
  });

  it("não sobe sem folga de uplink comprovada nem acima do teto duro", () => {
    let state = createAdaptiveState(2, 0);
    for (let i = 1; i <= 5; i++) {
      const d = decideQuality(state, {
        kind: "game",
        sample: { ...GOOD, availableOutgoingBitrateBps: 3_000_000 },
        nowMs: i * 3_000,
      });
      state = d.state;
      expect(d.level).toBe(2); // 720p60 exige 3,6M; sem folga, não sobe
    }
    // Economia de dados: teto 3 mesmo com amostras perfeitas.
    let capped = createAdaptiveState(3, 0);
    for (let i = 1; i <= 6; i++) {
      const d = decideQuality(capped, {
        kind: "game",
        sample: GOOD,
        nowMs: i * 3_000,
        network: { saveData: true },
      });
      capped = d.state;
      expect(d.level).toBe(3);
    }
  });

  it("orçamento estourado pausa o vídeo e mantém o piso de áudio", () => {
    const d = decideQuality(createAdaptiveState(2, 0), {
      kind: "camera",
      sample: { ...GOOD, availableOutgoingBitrateBps: 60_000 },
      nowMs: 5_000,
    });
    expect(d.action).toBe("pausar-video");
    expect(d.level).toBe(5);
    expect(d.step.audioBitrateBps).toBe(AUDIO_FLOOR_BPS);
    expect(d.audioAtRisk).toBe(false); // 60k × 0,85 ainda cobre o piso de 24k
    const starving = decideQuality(createAdaptiveState(5, 0), {
      kind: "camera",
      sample: { ...GOOD, availableOutgoingBitrateBps: 20_000 },
      nowMs: 9_000,
    });
    expect(starving.audioAtRisk).toBe(true);
    expect(starving.step.audioBitrateBps).toBe(AUDIO_FLOOR_BPS); // piso mantido mesmo assim
  });

  it("teto duro que aperta (entrou gente no mesh) reduz na hora", () => {
    const d = decideQuality(createAdaptiveState(0, 0), {
      kind: "game",
      sample: GOOD,
      nowMs: 2_000,
      viewers: 8,
    });
    expect(d.level).toBe(3);
    expect(d.estimatedUploadBps).toBe(
      (stepFor("game", 3).videoBitrateBps + stepFor("game", 3).audioBitrateBps) * 8,
    );
  });

  it("retoma o vídeo ao sair do só-áudio com rede boa", () => {
    let state = createAdaptiveState(5, 0);
    let last = decideQuality(state, { kind: "camera", sample: GOOD, nowMs: 12_000 });
    for (let i = 0; i < 4 && last.action !== "retomar-video"; i++) {
      state = last.state;
      last = decideQuality(state, { kind: "camera", sample: GOOD, nowMs: 14_000 + i * 2_000 });
    }
    expect(last.action).toBe("retomar-video");
    expect(last.level).toBe(4);
  });
});

describe("orçamento principal + facecam", () => {
  it("áudio reservado primeiro; facecam fica com fatia pequena", () => {
    const alloc = allocateUploadBudget({
      mainKind: "game",
      withFacecam: true,
      viewers: 1,
      availableUplinkBps: 8_000_000,
    });
    expect(alloc.audioBps).toBe(96_000);
    expect(alloc.facecamVideoBps).toBeLessThanOrEqual(700_000);
    expect(alloc.estimatedUploadBps).toBeLessThanOrEqual(8_000_000 * 0.85 + 96_000);
  });

  it("banda apertada pausa a facecam antes de tocar no áudio/principal", () => {
    const alloc = allocateUploadBudget({
      mainKind: "screen",
      withFacecam: true,
      viewers: 1,
      availableUplinkBps: 700_000,
    });
    expect(alloc.facecamLevel).toBe(5);
    expect(alloc.audioBps).toBe(64_000);
    expect(alloc.mainLevel).toBeLessThan(5);
  });

  it("uplink desconhecido usa degraus conservadores; espectadores dividem o bolo", () => {
    const unknown = allocateUploadBudget({ mainKind: "game", withFacecam: true });
    expect(unknown.mainLevel).toBe(1);
    expect(unknown.facecamLevel).toBe(2);
    const many = allocateUploadBudget({
      mainKind: "game",
      withFacecam: false,
      viewers: 10,
      availableUplinkBps: 10_000_000,
    });
    expect(many.mainLevel).toBeGreaterThanOrEqual(3);
    expect(many.estimatedUploadBps).toBeLessThanOrEqual(10_000_000);
  });
});

describe("constraints de captura", () => {
  it("coerentes com o degrau e com o contentHint do perfil", () => {
    const screen = captureConstraintsFor("screen", 1);
    expect(screen.width.max).toBe(1920);
    expect(screen.frameRate.max).toBe(15);
    expect(screen.contentHint).toBe("text");
    expect(captureConstraintsFor("game", 5).frameRate.max).toBe(1); // nunca 0
  });
});
