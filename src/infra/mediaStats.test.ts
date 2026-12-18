import { describe, expect, it, vi } from "vitest";
import {
  applyAudioSenderQuality,
  applyOpusPreferences,
  applyReceiverJitterBuffer,
  applySenderQuality,
  createStatsMonitor,
  jitterBufferTargetMs,
  normalizeStats,
  opusPreferencesFor,
  safeApplyOpusPreferences,
  type SenderLike,
} from "./mediaStats";

function reportAt(timestamp: number, overrides: Record<string, unknown> = {}) {
  const base = [
    {
      type: "candidate-pair",
      timestamp,
      state: "succeeded",
      nominated: true,
      currentRoundTripTime: 0.12,
      availableOutgoingBitrate: 5_000_000,
      availableIncomingBitrate: 8_000_000,
    },
    { type: "outbound-rtp", timestamp, kind: "video", bytesSent: 1_000_000, qualityLimitationReason: "bandwidth" },
    { type: "outbound-rtp", timestamp, kind: "audio", bytesSent: 50_000 },
    {
      type: "inbound-rtp",
      timestamp,
      kind: "audio",
      bytesReceived: 40_000,
      packetsLost: 10,
      packetsReceived: 990,
      jitter: 0.02,
    },
    {
      type: "inbound-rtp",
      timestamp,
      kind: "video",
      bytesReceived: 900_000,
      packetsLost: 0,
      packetsReceived: 2_000,
      jitter: 0.005,
      framesDropped: 5,
      framesReceived: 1_000,
      freezeCount: 1,
    },
    { type: "remote-inbound-rtp", timestamp, kind: "audio", fractionLost: 0.02, jitter: 0.03, roundTripTime: 0.2 },
  ];
  return base.map((s) => ({ ...s, ...(overrides[s.type] as object | undefined) }));
}

describe("normalizeStats", () => {
  it("extrai RTT, jitter, bitrate disponível e limitação de qualidade", () => {
    const { sample, details } = normalizeStats(reportAt(1_000));
    expect(sample.rttMs).toBeCloseTo(120);
    expect(sample.availableOutgoingBitrateBps).toBe(5_000_000);
    expect(sample.jitterMs).toBeCloseTo(30); // pior entre áudio local/remoto
    expect(details.qualityLimitationReason).toBe("bandwidth");
    expect(sample.packetLossRatio).toBeCloseTo(0.02); // fractionLost sem amostra anterior
  });

  it("calcula taxas por diferença entre amostras", () => {
    const first = normalizeStats(reportAt(1_000));
    const secondReport = reportAt(3_000, {
      "outbound-rtp": { bytesSent: 2_000_000 },
    });
    // Ajusta contadores específicos da segunda amostra.
    (secondReport[3] as Record<string, unknown>).packetsLost = 30;
    (secondReport[3] as Record<string, unknown>).packetsReceived = 1_970;
    (secondReport[4] as Record<string, unknown>).framesDropped = 25;
    (secondReport[4] as Record<string, unknown>).framesReceived = 1_400;
    (secondReport[4] as Record<string, unknown>).freezeCount = 4;
    const second = normalizeStats(secondReport, first.snapshot);
    // Vídeo 1 MB + áudio recontado: bitrate de saída positivo e plausível.
    expect(second.sample.outboundBitrateBps).toBeGreaterThan(0);
    // Perda no intervalo: 20 perdidos / (20 + 980 recebidos) = 2%.
    expect(second.sample.packetLossRatio).toBeCloseTo(0.02);
    expect(second.sample.framesDroppedRatio).toBeCloseTo(20 / 420);
    expect(second.sample.freezeCountDelta).toBe(3);
  });

  it("aceita Map (RTCStatsReport) e relatório vazio sem quebrar", () => {
    const map = new Map(reportAt(1_000).map((s, i) => [String(i), s]));
    expect(normalizeStats(map).sample.rttMs).toBeCloseTo(120);
    const empty = normalizeStats([]);
    expect(empty.sample.packetLossRatio).toBeNull();
    expect(empty.sample.jitterMs).toBeNull();
    expect(normalizeStats(null).sample.rttMs).toBeNull();
  });
});

function fakeSender(opts: { failFull?: boolean; failAll?: boolean } = {}) {
  const applied: RTCRtpSendParameters[] = [];
  const sender: SenderLike = {
    track: {},
    getParameters: () => ({ encodings: [{}] }) as RTCRtpSendParameters,
    setParameters: async (params) => {
      if (opts.failAll) throw new Error("recusado");
      const encoding = params.encodings?.[0] as Record<string, unknown> | undefined;
      if (opts.failFull && encoding && "networkPriority" in encoding) {
        throw new Error("networkPriority não suportado");
      }
      applied.push(params);
    },
  };
  return { sender, applied };
}

describe("aplicar degrau no sender", () => {
  it("vídeo: bitrate/fps/escala/degradação; facecam com prioridade baixa", async () => {
    const { sender, applied } = fakeSender();
    const result = await applySenderQuality(sender, "game", 1);
    expect(result.applied).toBe(true);
    const params = applied[0];
    expect(params.degradationPreference).toBe("maintain-framerate");
    expect(params.encodings?.[0].maxBitrate).toBe(3_500_000);
    expect(params.encodings?.[0].maxFramerate).toBe(60);
    expect(sender.track?.contentHint).toBe("motion");

    const face = fakeSender();
    await applySenderQuality(face.sender, "facecam", 2);
    const enc = face.applied[0].encodings?.[0] as Record<string, unknown>;
    expect(enc.priority).toBe("low");
    expect(enc.networkPriority).toBe("low");
  });

  it("vídeo pausado usa active=false, sem maxBitrate 0", async () => {
    const { sender, applied } = fakeSender();
    await applySenderQuality(sender, "camera", 5);
    expect(applied[0].encodings?.[0].active).toBe(false);
    expect(applied[0].encodings?.[0].maxBitrate).toBeUndefined();
  });

  it("navegador que rejeita campos novos recebe tentativa reduzida, sem quebrar", async () => {
    const { sender, applied } = fakeSender({ failFull: true });
    const result = await applySenderQuality(sender, "screen", 2);
    expect(result.applied).toBe(true);
    expect(applied[0].encodings?.[0].maxBitrate).toBe(1_500_000);
    const broken = fakeSender({ failAll: true });
    const failed = await applySenderQuality(broken.sender, "screen", 2);
    expect(failed.applied).toBe(false);
    expect(failed.warnings.join(" ")).toMatch(/setParameters/);
  });

  it("áudio: prioridade máxima e piso garantido", async () => {
    const { sender, applied } = fakeSender();
    await applyAudioSenderQuality(sender, "camera", 5);
    const enc = applied[0].encodings?.[0] as Record<string, unknown>;
    expect(enc.maxBitrate).toBe(24_000);
    expect(enc.priority).toBe("high");
    expect(enc.networkPriority).toBe("high");
    expect(enc.active).toBe(true);
  });
});

const SDP = [
  "v=0",
  "o=- 1 2 IN IP4 127.0.0.1",
  "m=audio 9 UDP/TLS/RTP/SAVPF 111 126",
  "a=rtpmap:111 opus/48000/2",
  "a=fmtp:111 minptime=10;useinbandfec=1",
  "a=rtpmap:126 telephone-event/8000",
  "m=video 9 UDP/TLS/RTP/SAVPF 96",
  "a=rtpmap:96 VP8/90000",
  "a=fmtp:96 x-google-flag=conference",
].join("\r\n");

describe("Opus via SDP", () => {
  it("ajusta fmtp do Opus preservando minptime e as outras linhas", () => {
    const out = applyOpusPreferences(SDP, { maxAverageBitrateBps: 32_000, stereo: false, dtx: true });
    expect(out).toContain("a=fmtp:111 minptime=10;useinbandfec=1;usedtx=1;maxaveragebitrate=32000;stereo=0;sprop-stereo=0;cbr=0");
    expect(out).toContain("a=fmtp:96 x-google-flag=conference");
    expect(out).toContain("\r\n");
  });

  it("é idempotente e atualiza valores existentes", () => {
    const prefs = { maxAverageBitrateBps: 96_000, stereo: true, dtx: false };
    const once = applyOpusPreferences(SDP, prefs);
    expect(applyOpusPreferences(once, prefs)).toBe(once);
    const changed = applyOpusPreferences(once, { ...prefs, maxAverageBitrateBps: 40_000 });
    expect(changed).toContain("maxaveragebitrate=40000");
    expect(changed).not.toContain("96000");
  });

  it("cria fmtp quando não existe; sem Opus devolve intacto", () => {
    const noFmtp = "m=audio 9 UDP/TLS/RTP/SAVPF 111\na=rtpmap:111 opus/48000/2\n";
    const out = applyOpusPreferences(noFmtp, { maxAverageBitrateBps: 24_000, stereo: false, dtx: true });
    expect(out).toContain("a=fmtp:111 useinbandfec=1;usedtx=1;maxaveragebitrate=24000");
    const noOpus = "m=audio 9 UDP/TLS/RTP/SAVPF 0\na=rtpmap:0 PCMU/8000\n";
    expect(applyOpusPreferences(noOpus, { maxAverageBitrateBps: 24_000, stereo: false, dtx: true })).toBe(noOpus);
    expect(safeApplyOpusPreferences("", opusPreferencesFor("camera", 0))).toBe("");
  });

  it("preferências por perfil: voz mono com DTX, jogo estéreo sem DTX", () => {
    expect(opusPreferencesFor("camera", 0)).toMatchObject({ stereo: false, dtx: true, fec: true });
    expect(opusPreferencesFor("game", 0)).toMatchObject({ stereo: true, dtx: false, maxAverageBitrateBps: 96_000 });
    expect(opusPreferencesFor("camera", 5).maxAverageBitrateBps).toBe(24_000);
  });
});

describe("jitter buffer", () => {
  it("áudio: buffer cresce com o jitter, entre 60 e 300 ms", () => {
    expect(jitterBufferTargetMs({ jitterMs: 5 }, "audio")).toBe(60);
    expect(jitterBufferTargetMs({ jitterMs: 40 }, "audio")).toBe(100);
    expect(jitterBufferTargetMs({ jitterMs: 500 }, "audio")).toBe(300);
    expect(jitterBufferTargetMs({}, "audio")).toBe(100);
  });

  it("vídeo: só mexe com congelamento/jitter alto (não atrasa a live à toa)", () => {
    expect(jitterBufferTargetMs({ jitterMs: 10 }, "video")).toBeNull();
    expect(jitterBufferTargetMs({ jitterMs: 10, freezeCountDelta: 3 }, "video")).toBeGreaterThanOrEqual(200);
  });

  it("aplica onde a API existe, com feature-detect e try/catch", () => {
    const receiver: { jitterBufferTarget?: number | null; playoutDelayHint?: number | null } = {
      jitterBufferTarget: null,
      playoutDelayHint: null,
    };
    const result = applyReceiverJitterBuffer(receiver, 150);
    expect(result.applied).toEqual(["jitterBufferTarget", "playoutDelayHint"]);
    expect(receiver.jitterBufferTarget).toBe(150);
    expect(receiver.playoutDelayHint).toBeCloseTo(0.15);
    expect(applyReceiverJitterBuffer({}, 150).applied).toEqual([]);
    const hostile = {
      get jitterBufferTarget() { return null; },
      set jitterBufferTarget(_v: number | null) { throw new Error("não"); },
    };
    expect(applyReceiverJitterBuffer(hostile, 100).warnings).toHaveLength(1);
  });
});

describe("monitor de estatísticas", () => {
  it("coleta em intervalo, guarda snapshot anterior e para limpo", async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const pc = {
        getStats: async () => reportAt(1_000 + ++calls * 2_000),
      };
      const samples: number[] = [];
      const monitor = createStatsMonitor(pc, {
        intervalMs: 2_000,
        onSample: (s) => samples.push(s.snapshot.timestampMs),
      });
      await vi.advanceTimersByTimeAsync(6_000);
      expect(samples).toEqual([3_000, 5_000, 7_000]);
      monitor.stop();
      await vi.advanceTimersByTimeAsync(6_000);
      expect(samples).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("erro de getStats vai para onError e não mata o monitor", async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const pc = {
        getStats: async () => {
          calls++;
          if (calls === 1) throw new Error("peer fechou");
          return reportAt(5_000);
        },
      };
      const errors: unknown[] = [];
      const ok: unknown[] = [];
      const monitor = createStatsMonitor(pc, {
        intervalMs: 1_000,
        onSample: (s) => ok.push(s),
        onError: (e) => errors.push(e),
      });
      await vi.advanceTimersByTimeAsync(2_500);
      expect(errors).toHaveLength(1);
      expect(ok.length).toBeGreaterThanOrEqual(1);
      monitor.stop();
    } finally {
      vi.useRealTimers();
    }
  });
});
