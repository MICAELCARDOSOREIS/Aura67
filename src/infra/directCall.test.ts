import { afterEach, expect, it, vi } from "vitest";
import {
  clampFacecamPip,
  defaultFacecamPip,
  directCall,
  facecamEncoding,
  facecamPipFromDrag,
  facecamPipSizeFromDrag,
  nextFacecamPipCorner,
  parseFacecamPip,
  screenShareStatusText,
  selectVideoTracks,
} from "./directCall";

afterEach(() => vi.unstubAllGlobals());

it("prioriza movimento no Go Live e encerra as capturas ao parar e sair", async () => {
  const track = () => ({
    stop: vi.fn(),
    applyConstraints: vi.fn(),
    contentHint: "",
  });
  const sound = track();
  const mixed = track();
  vi.stubGlobal(
    "AudioContext",
    class {
      resume() {}
      close() {}
      createMediaStreamDestination() {
        return { stream: { getTracks: () => [mixed], getAudioTracks: () => [mixed] } };
      }
      createMediaStreamSource() {
        return { connect: vi.fn(), disconnect: vi.fn() };
      }
    },
  );
  const game = track(),
    screen = track();
  const capture = vi
    .fn()
    .mockResolvedValueOnce({
      getTracks: () => [sound, game],
      getVideoTracks: () => [game],
      getAudioTracks: () => [sound],
    })
    .mockResolvedValueOnce({ getTracks: () => [screen] });
  vi.stubGlobal("navigator", { mediaDevices: { getDisplayMedia: capture } });
  vi.stubGlobal("MediaStream", class {});
  vi.stubGlobal("document", {
    createElement: () => ({
      setAttribute: vi.fn(),
      append: vi.fn(),
      remove: vi.fn(),
      play: vi.fn().mockResolvedValue(undefined),
    }),
  });
  vi.stubGlobal(
    "WebSocket",
    class {
      onmessage?: (e: { data: string }) => void;
      constructor() {
        queueMicrotask(() =>
          this.onmessage?.({
            data: JSON.stringify({ type: "welcome", peers: [] }),
          }),
        );
      }
      close() {}
    },
  );
  const controller = new AbortController();
  const report = vi.fn();
  const room = await directCall(
    "wss://example.invalid",
    "test",
    controller.signal,
    report,
  );
  expect(capture).not.toHaveBeenCalled();
  await room.startScreenShare("game");
  expect(capture).toHaveBeenCalledWith({
    audio: true,
    video: { displaySurface: "window", frameRate: { ideal: 60 } },
  });
  expect(report).toHaveBeenLastCalledWith(
    expect.objectContaining({ gameAudio: true }),
  );
  expect(game.contentHint).toBe("motion");
  expect(game.applyConstraints).toHaveBeenCalledWith({
    width: { max: 1280 },
    height: { max: 720 },
    frameRate: { ideal: 30, max: 30 },
  });
  await room.setStreamSettings?.({ quality: "1080p", fps: 60 });
  expect(game.applyConstraints).toHaveBeenLastCalledWith({
    width: { max: 1920 },
    height: { max: 1080 },
    frameRate: { ideal: 60, max: 60 },
  });
  await room.stopScreenShare();
  expect(sound.stop).toHaveBeenCalledOnce();
  expect(game.stop).toHaveBeenCalledOnce();
  await room.startScreenShare("screen");
  expect(screen.contentHint).toBe("detail");
  controller.abort();
  expect(mixed.stop).toHaveBeenCalledOnce();
  expect(screen.stop).toHaveBeenCalledOnce();
});

it("seleciona tela como principal e câmera como facecam só com as duas ligadas", () => {
  const screen = { kind: "video" }, camera = { kind: "video" };
  expect(selectVideoTracks(screen, camera)).toEqual({
    main: screen, facecam: camera, facecamActive: true,
  });
  expect(selectVideoTracks(undefined, camera)).toEqual({
    main: camera, facecam: null, facecamActive: false,
  });
  expect(selectVideoTracks(screen, undefined)).toEqual({
    main: screen, facecam: null, facecamActive: false,
  });
  expect(selectVideoTracks(undefined, undefined).main).toBeNull();
});

it("facecam usa qualidade modesta e cai com a audiência", () => {
  expect(facecamEncoding(720, 1)).toEqual({
    maxBitrate: 400_000, maxFramerate: 24, scaleResolutionDownBy: 2,
  });
  expect(facecamEncoding(1080, 12).maxBitrate).toBeLessThan(200_000);
  expect(facecamEncoding(1080, 12).scaleResolutionDownBy).toBe(3);
  expect(facecamEncoding(undefined, 0).scaleResolutionDownBy).toBe(2);
});

it("texto do compartilhamento é humano, sem label técnico da track", () => {
  expect(screenShareStatusText({ self: true })).toBe(
    "Você está compartilhando sua tela",
  );
  expect(screenShareStatusText({ self: true, facecam: true })).toContain(
    "com a câmera sobre a tela",
  );
  expect(screenShareStatusText({ self: false, name: "Maria" })).toBe(
    "Maria está compartilhando a tela",
  );
  expect(screenShareStatusText({ self: false })).not.toContain("screen:");
});

it("PiP alterna cantos, arrasta com limites e persiste tamanho válido", () => {
  let pip = { ...defaultFacecamPip };
  pip = nextFacecamPipCorner(pip);
  expect(pip).toMatchObject({ x: 0, y: 1 });
  pip = nextFacecamPipCorner(nextFacecamPipCorner(pip));
  expect(pip).toMatchObject({ x: 1, y: 0 });
  expect(facecamPipFromDrag(defaultFacecamPip, -250, -225, 500, 450))
    .toMatchObject({ x: 0.5, y: 0.5 });
  expect(facecamPipFromDrag(defaultFacecamPip, 9999, 9999, 500, 450))
    .toMatchObject({ x: 1, y: 1 });
  expect(facecamPipSizeFromDrag(defaultFacecamPip, 80, 800).size).toBe(38);
  expect(clampFacecamPip({ x: 2, y: -1, size: 99 })).toEqual({
    x: 1, y: 0, size: 48,
  });
  expect(parseFacecamPip("lixo")).toEqual(defaultFacecamPip);
  expect(parseFacecamPip('{"x":0,"y":0,"size":20}')).toEqual({
    x: 0, y: 0, size: 20,
  });
});

/** Malha falsa: dois directCall ligados por sinalização em memória. */
function setupMesh() {
  const element = (): any => {
    const el: any = {
      children: [], style: {}, dataset: {}, attrs: {}, className: "",
      hidden: false, play: vi.fn().mockResolvedValue(undefined),
      pause: vi.fn(),
      setAttribute: (k: string, v: string) => { el.attrs[k] = v; },
      getAttribute: (k: string) => el.attrs[k] ?? null,
      removeAttribute: (k: string) => { delete el.attrs[k]; },
      append: (...kids: unknown[]) => el.children.push(...kids),
      remove: vi.fn(),
      getBoundingClientRect: () => ({ width: 800, height: 450 }),
      setPointerCapture: vi.fn(),
    };
    return el;
  };
  const track = (label: string): any => ({
    kind: "video", label, muted: false, contentHint: "",
    stop: vi.fn(), applyConstraints: vi.fn().mockResolvedValue(undefined),
    getSettings: () => ({ height: 720 }),
    addEventListener: vi.fn(),
  });
  const cameras: any[] = [], screens: any[] = [];
  const streamOf = (t: any) => ({
    getTracks: () => [t], getVideoTracks: () => [t], getAudioTracks: () => [],
  });
  vi.stubGlobal("navigator", { mediaDevices: {
    getUserMedia: vi.fn(async () => { const t = track("camera"); cameras.push(t); return streamOf(t); }),
    getDisplayMedia: vi.fn(async () => { const t = track("screen:29:0:s"); screens.push(t); return streamOf(t); }),
  } });
  const docListeners = new Map<string, Array<() => void>>();
  const doc: any = { hidden: false, visibilityState: "visible",
    createElement: () => element(),
    addEventListener: (type: string, cb: () => void) =>
      docListeners.set(type, [...(docListeners.get(type) ?? []), cb]),
    removeEventListener: (type: string, cb: () => void) =>
      docListeners.set(type, (docListeners.get(type) ?? []).filter((item) => item !== cb)) };
  vi.stubGlobal("document", doc);
  const setHidden = (value: boolean) => {
    doc.hidden = value;
    doc.visibilityState = value ? "hidden" : "visible";
    for (const cb of docListeners.get("visibilitychange") ?? []) cb();
  };
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
  });
  vi.stubGlobal("MediaStream", class {
    tracks: unknown[];
    constructor(tracks: unknown[] = []) { this.tracks = [...tracks]; }
    addTrack(t: unknown) { this.tracks.push(t); }
    getTracks() { return this.tracks; }
  });
  const OPUS_SDP = "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n" +
    "a=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;useinbandfec=0";
  const pcs: any[] = [];
  class FakePC {
    transceivers: any[] = [];
    channels: any[] = [];
    signalingState = "stable";
    connectionState = "connected";
    iceConnectionState = "connected";
    lastOfferOptions: any;
    localDescription: any = null;
    ontrack: any; onicecandidate: any; onconnectionstatechange: any;
    remoteTracks = new Map<number, any>();
    constructor() { pcs.push(this); }
    addTransceiver(kind: string) {
      const sender: any = {
        track: null, params: { encodings: [{}] },
        replaceTrack: vi.fn(async (t: unknown) => { sender.track = t; }),
        getParameters: () => sender.params,
        setParameters: vi.fn(async (p: unknown) => { sender.params = p; }),
      };
      const transceiver = { direction: "sendrecv", sender, receiver: { track: { kind } } };
      this.transceivers.push(transceiver);
      return transceiver;
    }
    getTransceivers() { return this.transceivers; }
    createDataChannel() {
      const channel: any = { readyState: "open", onopen: null, onmessage: null,
        send: (data: string) => {
          for (const pc of pcs) if (pc !== this)
            for (const other of pc.channels)
              queueMicrotask(() => other.onmessage?.({ data }));
        } };
      this.channels.push(channel);
      return channel;
    }
    async getStats() {
      return [
        { type: "candidate-pair", timestamp: Date.now(), nominated: true, state: "succeeded",
          currentRoundTripTime: 0.05, availableOutgoingBitrate: 20_000_000 },
        { type: "remote-inbound-rtp", timestamp: Date.now(), fractionLost: 0,
          jitter: 0.005, roundTripTime: 0.05 },
      ];
    }
    async createOffer(options?: any) {
      this.lastOfferOptions = options;
      return { type: "offer", sdp: OPUS_SDP, mlines: this.transceivers.map((t) => t.receiver.track.kind) };
    }
    async createAnswer() {
      return { type: "answer", sdp: OPUS_SDP, mlines: this.transceivers.map((t) => t.receiver.track.kind) };
    }
    async setLocalDescription(desc: any) {
      if (desc?.type === "rollback") { this.signalingState = "stable"; this.localDescription = null; return; }
      this.localDescription = desc;
      this.signalingState = desc.type === "offer" ? "have-local-offer" : "stable";
    }
    async setRemoteDescription(desc: any) {
      (desc.mlines ?? []).forEach((kind: string, index: number) => {
        if (!this.transceivers[index]) this.addTransceiver(kind);
        const transceiver = this.transceivers[index];
        if (!this.remoteTracks.has(index)) this.remoteTracks.set(index, track(`remote-${kind}-${index}`));
        const remote = this.remoteTracks.get(index);
        // ontrack é tarefa (macrotask) no navegador, não microtask.
        setTimeout(() => this.ontrack?.({ track: remote, transceiver }), 0);
      });
      this.signalingState = desc.type === "offer" ? "have-remote-offer" : "stable";
    }
    async addIceCandidate() {}
    close() { this.connectionState = "closed"; }
  }
  vi.stubGlobal("RTCPeerConnection", FakePC);
  const sockets: any[] = [];
  const roles = new Map<string, string>();
  class FakeSocket {
    id = `peer-${sockets.length + 1}`;
    readyState = 1;
    onmessage: any; onclose: any;
    constructor() { sockets.push(this); }
    send(raw: string) {
      const msg = JSON.parse(raw);
      const target = sockets.find((s) => s.id === msg.to);
      if (target) queueMicrotask(() =>
        target.onmessage?.({ data: JSON.stringify({ from: this.id, type: msg.type, value: msg.value }) }));
    }
    close() { this.readyState = 3; }
  }
  vi.stubGlobal("WebSocket", FakeSocket);
  const flush = async () => {
    for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
  };
  async function joinRoom(role: "host" | "audience" | "participant", nickname: string) {
    const controller = new AbortController();
    const report = vi.fn();
    const promise = directCall("wss://example.invalid", "test", controller.signal, report, nickname, role);
    const socket = sockets[sockets.length - 1];
    roles.set(socket.id, role);
    const others = sockets.slice(0, -1);
    socket.onmessage({ data: JSON.stringify({
      type: "welcome",
      peers: others.map((s) => s.id),
      peerRoles: Object.fromEntries(others.map((s) => [s.id, roles.get(s.id)])),
    }) });
    for (const other of others)
      other.onmessage({ data: JSON.stringify({ from: socket.id, type: "joined", role }) });
    const session = await promise;
    await flush();
    return { session, controller, report, socket };
  }
  const findPips = (root: any): any[] => [
    ...(root.className === "facecam-pip" ? [root] : []),
    ...(root.children ?? []).flatMap(findPips),
  ];
  return { pcs, cameras, screens, flush, joinRoom, findPips, store, setHidden };
}

it("audiência recvonly recebe tela + facecam e o PiP aparece dos dois lados", async () => {
  const mesh = setupMesh();
  const host = await mesh.joinRoom("host", "Anfitrião");
  const audience = await mesh.joinRoom("audience", "Espectadora");
  const [pcAudience, pcHost] = mesh.pcs;
  expect(pcHost.transceivers).toHaveLength(2);
  expect(pcAudience.transceivers.every((t: any) => t.direction === "recvonly")).toBe(true);

  // Só câmera: continua um fluxo de vídeo, sem renegociar.
  await host.session.toggle("video", true);
  await mesh.flush();
  expect(pcHost.transceivers).toHaveLength(2);
  expect(pcHost.transceivers[1].sender.track).toBe(mesh.cameras[0]);

  // Tela + câmera: segundo sender via renegociação, audiência adota recvonly.
  await host.session.startScreenShare("screen");
  await mesh.flush();
  expect(pcHost.transceivers.map((t: any) => t.receiver.track.kind))
    .toEqual(["audio", "video", "video"]);
  expect(pcHost.transceivers[1].sender.track).toBe(mesh.screens[0]);
  expect(pcHost.transceivers[2].sender.track).toBe(mesh.cameras[0]);
  expect(pcHost.transceivers[2].sender.params.encodings[0]).toMatchObject({
    maxBitrate: 400_000, maxFramerate: 24, scaleResolutionDownBy: 2,
  });
  expect(pcAudience.transceivers).toHaveLength(3);
  expect(pcAudience.transceivers.every((t: any) => t.direction === "recvonly")).toBe(true);
  expect(pcHost.signalingState).toBe("stable");
  expect(pcAudience.signalingState).toBe("stable");
  expect(host.report).toHaveBeenLastCalledWith(
    expect.objectContaining({ screen: true, video: true, facecam: true }),
  );
  expect(mesh.findPips(host.session.ui).some((pip) => !pip.hidden)).toBe(true);
  expect(mesh.findPips(audience.session.ui).some((pip) => !pip.hidden)).toBe(true);

  // Parar a tela: câmera volta ao fluxo principal, facecam some, sem renegociar.
  await host.session.stopScreenShare();
  await mesh.flush();
  expect(pcHost.transceivers).toHaveLength(3);
  expect(pcHost.transceivers[1].sender.track).toBe(mesh.cameras[0]);
  expect(pcHost.transceivers[2].sender.track).toBeNull();
  expect(mesh.findPips(audience.session.ui).every((pip) => pip.hidden)).toBe(true);

  // Só tela, depois câmera durante a live: reaproveita o segundo sender.
  await host.session.toggle("video", false);
  await host.session.startScreenShare("screen");
  await mesh.flush();
  expect(pcHost.transceivers[2].sender.track).toBeNull();
  await host.session.toggle("video", true);
  await mesh.flush();
  expect(pcHost.transceivers).toHaveLength(3);
  expect(pcHost.transceivers[2].sender.track).toBe(mesh.cameras[1]);
  expect(mesh.findPips(audience.session.ui).some((pip) => !pip.hidden)).toBe(true);

  host.controller.abort();
  audience.controller.abort();
});

it("dois participantes ligando facecam ao mesmo tempo resolvem a colisão", async () => {
  const mesh = setupMesh();
  const first = await mesh.joinRoom("participant", "Primeira");
  const second = await mesh.joinRoom("participant", "Segundo");
  await first.session.toggle("video", true);
  await second.session.toggle("video", true);
  await mesh.flush();
  await Promise.all([
    first.session.startScreenShare("screen"),
    second.session.startScreenShare("screen"),
  ]);
  await mesh.flush();
  expect(mesh.pcs).toHaveLength(2);
  for (const pc of mesh.pcs) {
    expect(pc.transceivers.map((t: any) => t.receiver.track.kind))
      .toEqual(["audio", "video", "video"]);
    expect(pc.signalingState).toBe("stable");
    expect(pc.transceivers[2].sender.track?.label).toBe("camera");
  }
  expect(mesh.findPips(first.session.ui).some((pip) => !pip.hidden)).toBe(true);
  expect(mesh.findPips(second.session.ui).some((pip) => !pip.hidden)).toBe(true);
  first.controller.abort();
  second.controller.abort();
});

it("integra indicador, Opus, segundo plano e ICE restart de quem ofereceu", async () => {
  const mesh = setupMesh();
  const host = await mesh.joinRoom("host", "Anfitrião");
  const audience = await mesh.joinRoom("audience", "Espectadora");
  const [pcAudience, pcHost] = mesh.pcs;
  await host.session.toggle("video", true);
  await host.session.startScreenShare("screen");
  await mesh.flush();
  // Indicador exposto no MediaState dos dois lados.
  expect(host.report).toHaveBeenLastCalledWith(
    expect.objectContaining({ connectionLevel: "boa", peers: 1 }),
  );
  expect(audience.report).toHaveBeenLastCalledWith(
    expect.objectContaining({ connectionLevel: "boa" }),
  );
  // Opus aplicado na oferta (renegociação da facecam) e na resposta.
  expect(pcHost.localDescription.sdp).toContain("useinbandfec=1");
  expect(pcAudience.localDescription.sdp).toContain("useinbandfec=1");
  expect(pcHost.localDescription.sdp).toContain("maxaveragebitrate=");
  // Segundo plano: facecam pausa e o principal reduz; voltar restaura.
  mesh.setHidden(true);
  await mesh.flush();
  expect(pcHost.transceivers[2].sender.params.encodings[0].active).toBe(false);
  expect(pcHost.transceivers[1].sender.params.encodings[0].maxFramerate).toBeLessThanOrEqual(10);
  mesh.setHidden(false);
  await mesh.flush();
  expect(pcHost.transceivers[2].sender.params.encodings[0].active).toBe(true);
  expect(pcHost.transceivers[1].sender.params.encodings[0].maxFramerate).toBeGreaterThan(10);
  // Falha no peer de quem ofereceu (audiência entrou depois): ICE restart
  // pela sinalização existente, sem derrubar o peer nem a live.
  const random = vi.spyOn(Math, "random").mockReturnValue(0);
  pcAudience.connectionState = "failed";
  pcAudience.iceConnectionState = "failed";
  pcAudience.onconnectionstatechange();
  await mesh.flush();
  expect(pcAudience.lastOfferOptions).toEqual({ iceRestart: true });
  expect(pcAudience.signalingState).toBe("stable");
  expect(pcHost.signalingState).toBe("stable");
  expect(audience.report).toHaveBeenLastCalledWith(
    expect.objectContaining({ connectionLevel: "reconectando", peers: 1 }),
  );
  pcAudience.connectionState = "connected";
  pcAudience.iceConnectionState = "connected";
  pcAudience.onconnectionstatechange();
  await mesh.flush();
  expect(audience.report).toHaveBeenLastCalledWith(
    expect.objectContaining({ connectionLevel: "boa", peers: 1 }),
  );
  random.mockRestore();
  host.controller.abort();
  audience.controller.abort();
});
