import { describe, expect, it, vi } from "vitest";
import {
  createAdaptivePeer,
  createRecoveryController,
  dataSaverWarning,
  type AdaptiveContext,
} from "./adaptiveCall";

function sender(contentHint = "detail") {
  const fake: any = {
    track: { contentHint },
    params: { encodings: [{}] },
    getParameters: () => fake.params,
    setParameters: vi.fn(async (params: unknown) => {
      fake.params = params;
    }),
  };
  return fake;
}

const fastHints = {
  network: { effectiveType: "4g", downlinkMbps: 20, saveData: false },
  device: { hardwareConcurrency: 8, deviceMemoryGb: 8 },
};

function setup(overrides: Partial<AdaptiveContext> = {}, stats: unknown[] = []) {
  const audio = sender(), main = sender(), facecam = sender("motion");
  const context: AdaptiveContext = {
    kind: "screen",
    viewers: 1,
    publishing: true,
    hidden: false,
    hints: fastHints,
    mainCeiling: { maxBitrate: 2_500_000, maxFramerate: 30, scaleResolutionDownBy: 1 },
    facecamCeiling: { maxBitrate: 400_000, maxFramerate: 24, scaleResolutionDownBy: 2 },
    ...overrides,
  };
  const statuses: any[] = [];
  const pc: any = {
    connectionState: "connected",
    getStats: vi.fn(async () => stats),
  };
  const peer = createAdaptivePeer({
    pc,
    getSenders: () => ({ audio, main, facecam }),
    getContext: () => context,
    onStatus: (status) => statuses.push(status),
    monitorIntervalMs: 5,
  });
  return { audio, main, facecam, context, statuses, pc, peer };
}

const encoding = (fake: any) => fake.params.encodings[0];

describe("motor adaptativo por peer", () => {
  it("aplica áudio prioritário e respeita os dois tetos (adaptativo + existentes)", async () => {
    const { audio, main, facecam, peer } = setup();
    await peer.refresh();
    // Áudio primeiro, prioridade alta, bitrate do degrau.
    expect(encoding(audio)).toMatchObject({ maxBitrate: 64_000, priority: "high", active: true });
    // Degrau 0 de tela seria 4,5 Mbps; teto do usuário/audiência manda.
    expect(encoding(main)).toMatchObject({
      maxBitrate: 2_500_000, maxFramerate: 30, scaleResolutionDownBy: 1, active: true,
    });
    // Facecam: degrau seria 700 kbps; teto facecamEncoding manda.
    expect(encoding(facecam)).toMatchObject({
      maxBitrate: 400_000, maxFramerate: 24, scaleResolutionDownBy: 2,
    });
    // contentHint da captura não é trocado pelo perfil.
    expect(main.track.contentHint).toBe("detail");
    peer.stop();
  });

  it("economia de dados começa reduzida, avisa e mantém o piso de áudio", async () => {
    expect(dataSaverWarning({ saveData: true })).toContain("Economia de dados");
    expect(dataSaverWarning({ effectiveType: "2g" })).toContain("muito lenta");
    expect(dataSaverWarning({ effectiveType: "3g" })).toContain("3G");
    expect(dataSaverWarning({ effectiveType: "4g" })).toBeUndefined();
    const { audio, main, peer } = setup({
      hints: { network: { saveData: true, effectiveType: "4g" }, device: {} },
    });
    await peer.refresh();
    expect(peer.status()).toMatchObject({ level: "oscilando" });
    expect(peer.status().step).toBeGreaterThanOrEqual(3);
    expect(encoding(main).maxBitrate).toBeLessThanOrEqual(900_000);
    expect(encoding(audio).maxBitrate).toBeGreaterThanOrEqual(32_000);
    peer.stop();
  });

  it("monitor derruba o vídeo em rede crítica sem derrubar o áudio", async () => {
    const badStats = [
      { type: "remote-inbound-rtp", timestamp: 1000, fractionLost: 0.2, jitter: 0.2, roundTripTime: 0.8 },
      { type: "candidate-pair", timestamp: 1000, nominated: true, state: "succeeded",
        currentRoundTripTime: 0.8, availableOutgoingBitrate: 100_000 },
      { type: "inbound-rtp", timestamp: 1000, kind: "audio", packetsLost: 50, packetsReceived: 100, jitter: 0.2 },
    ];
    const { audio, main, peer, pc } = setup({}, badStats);
    await peer.refresh();
    peer.start();
    await vi.waitFor(() => expect(peer.status().level).toBe("critica"));
    await vi.waitFor(() => expect(encoding(main).active).toBe(false));
    expect(peer.status().step).toBe(5); // só áudio
    expect(encoding(audio)).toMatchObject({ active: true, maxBitrate: 32_000 });
    peer.stop();
    const calls = pc.getStats.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(pc.getStats.mock.calls.length).toBe(calls); // monitor parou
  });

  it("segundo plano reduz o degrau e pausa a facecam; voltar restaura", async () => {
    const { audio, main, facecam, context, peer } = setup();
    await peer.refresh();
    expect(peer.status().step).toBe(0);
    context.hidden = true;
    await peer.refresh();
    expect(peer.status().step).toBe(3); // hiddenCapLevel(screen)
    expect(encoding(main)).toMatchObject({ maxBitrate: 900_000, maxFramerate: 10 });
    expect(encoding(facecam).active).toBe(false);
    expect(encoding(audio).maxBitrate).toBe(64_000); // áudio não cai por visibilidade
    context.hidden = false;
    await peer.refresh();
    expect(peer.status().step).toBe(0); // volta na hora, sem histerese
    expect(encoding(main).maxBitrate).toBe(2_500_000);
    expect(encoding(facecam).active).toBe(true);
    peer.stop();
  });

  it("audiência somente-recepção nunca aplica sender", async () => {
    const { audio, main, facecam, peer } = setup({ publishing: false });
    await peer.refresh();
    for (const fake of [audio, main, facecam])
      expect(fake.setParameters).not.toHaveBeenCalled();
    peer.stop();
  });

  it("Opus entra na descrição local conforme tipo/degrau, sem SDP não mexe", () => {
    const sdp = [
      "v=0", "m=audio 9 UDP/TLS/RTP/SAVPF 111",
      "a=rtpmap:111 opus/48000/2", "a=fmtp:111 minptime=10;useinbandfec=0",
    ].join("\r\n");
    const camera = setup({ kind: "camera" }).peer;
    const answer = camera.withOpus({ type: "answer", sdp });
    expect(answer.sdp).toContain("useinbandfec=1");
    expect(answer.sdp).toContain("usedtx=1"); // voz: DTX
    expect(answer.sdp).toContain("stereo=0");
    expect(answer.sdp).toContain("maxaveragebitrate=40000");
    expect(camera.withOpus({ type: "offer" })).toEqual({ type: "offer" });
    camera.stop();
    const game = setup({ kind: "game" }).peer;
    const offer = game.withOpus({ type: "offer", sdp });
    expect(offer.sdp).toContain("stereo=1");
    expect(offer.sdp).toContain("usedtx=0"); // som de jogo: sem DTX
    game.stop();
  });
});

describe("escada de reconexão", () => {
  function harness(offerer: boolean, initial?: any) {
    let now = 0;
    let state: any = { connectionState: "connected", iceConnectionState: "connected", online: true };
    const timers: Array<{ cb: () => void; ms: number }> = [];
    const events = { restart: vi.fn(), rejoin: vi.fn(), giveUp: vi.fn(), status: vi.fn() };
    const controller = createRecoveryController({
      isOfferer: () => offerer,
      getState: () => state,
      onIceRestart: events.restart,
      onRejoin: events.rejoin,
      onGiveUp: events.giveUp,
      onStatus: events.status,
      initial,
      now: () => now,
      random: () => 0, // backoff zero: determinístico
      setTimeoutFn: (cb, ms) => { timers.push({ cb, ms }); return timers.length; },
      clearTimeoutFn: () => { timers.length = 0; },
    });
    const runTimers = () => {
      const pending = timers.splice(0);
      for (const timer of pending) { now += timer.ms; timer.cb(); }
    };
    return { controller, events, timers, runTimers,
      setState: (next: any) => { state = { ...state, ...next }; } };
  }

  it("quem ofereceu: graça, ICE restart x2, depois reentra preservando contagens", () => {
    const h = harness(true);
    h.setState({ connectionState: "disconnected", iceConnectionState: "disconnected" });
    h.controller.handleStateChange();
    expect(h.controller.status()).toBe("reconectando");
    expect(h.events.restart).not.toHaveBeenCalled(); // graça primeiro
    h.runTimers(); // fim da graça -> ICE restart
    expect(h.events.restart).toHaveBeenCalledTimes(1);
    h.runTimers(); // não voltou -> segundo restart
    expect(h.events.restart).toHaveBeenCalledTimes(2);
    h.runTimers(); // esgotou restart -> reentrar
    expect(h.events.rejoin).toHaveBeenCalledTimes(1);
    expect(h.events.rejoin.mock.calls[0][0]).toMatchObject({
      rejoinsTried: 1, iceRestartsTried: 0,
    });
    expect(h.events.giveUp).not.toHaveBeenCalled();
  });

  it("polite nunca faz ICE restart: aguarda e reentra se não voltar", () => {
    const h = harness(false);
    h.setState({ connectionState: "failed", iceConnectionState: "failed" });
    h.controller.handleStateChange();
    h.runTimers();
    h.runTimers();
    expect(h.events.restart).not.toHaveBeenCalled();
    expect(h.events.rejoin).toHaveBeenCalledTimes(1);
  });

  it("voltar a conectar zera a escada; offline não queima tentativa", () => {
    const h = harness(true);
    h.setState({ connectionState: "disconnected", online: false });
    h.controller.handleStateChange();
    expect(h.controller.status()).toBe("sem-rede");
    expect(h.controller.counts()).toMatchObject({ iceRestartsTried: 0, rejoinsTried: 0 });
    h.setState({ connectionState: "connected", iceConnectionState: "connected", online: true });
    h.controller.handleStateChange();
    expect(h.controller.status()).toBe("conectado");
    expect(h.controller.counts().downSinceMs).toBeNull();
  });

  it("desiste só ao esgotar restart + reentradas, com motivo humano", () => {
    const h = harness(true, { iceRestartsTried: 2, rejoinsTried: 3, downSinceMs: 0 });
    h.setState({ connectionState: "failed", iceConnectionState: "failed" });
    h.controller.handleStateChange();
    expect(h.events.giveUp).toHaveBeenCalledTimes(1);
    expect(h.events.giveUp.mock.calls[0][0]).toContain("Não foi possível reconectar");
    expect(h.controller.status()).toBe("encerrado");
  });
});
