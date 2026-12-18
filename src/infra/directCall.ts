import type { ShareMode } from "../domain/call";
import type { CallSession } from "./call";

export type Device = "audio" | "video";
export type StreamQuality = "480p" | "720p" | "1080p";
export type StreamSettings = { quality: StreamQuality; fps: 15 | 30 | 60 };
const qualityDimensions: Record<
  StreamQuality,
  { width: number; height: number; bitrate: number }
> = {
  "480p": { width: 854, height: 480, bitrate: 1_000_000 },
  "720p": { width: 1280, height: 720, bitrate: 2_500_000 },
  "1080p": { width: 1920, height: 1080, bitrate: 4_500_000 },
};
export type MediaState = {
  audio: boolean;
  video: boolean;
  screen: boolean;
  peers: number;
  videoPeers?: number;
  gameAudio?: boolean;
  speaking?: boolean;
  participants?: {
    id: string;
    name: string;
    live: boolean;
    speaking: boolean;
    volume: (value: number) => void;
  }[];
  connection: "waiting" | "connecting" | "connected" | "reconnecting";
  source?: string;
  quality: StreamQuality;
  fps: StreamSettings["fps"];
  error?: string;
};
export async function constrainStreamTrack(
  track: MediaStreamTrack,
  settings: StreamSettings,
) {
  const dimensions = qualityDimensions[settings.quality];
  await track.applyConstraints({
    width: { max: dimensions.width },
    height: { max: dimensions.height },
    frameRate: { ideal: settings.fps, max: settings.fps },
  });
}
export const idleMedia: MediaState = {
  audio: false,
  video: false,
  screen: false,
  peers: 0,
  videoPeers: 0,
  connection: "waiting",
  quality: "720p",
  fps: 30,
};

export async function directCall(
  gateway: string,
  token: string,
  signal: AbortSignal,
  update: (state: MediaState) => void,
  nickname = "Participante",
): Promise<CallSession> {
  signal.throwIfAborted();
  const socket = new WebSocket(gateway, ["aura67", token]);
  const ui = document.createElement("div");
  ui.className = "direct-grid";
  const tile = (local: boolean, name: string) => {
    const video = document.createElement("video");
    video.autoplay = true;
    video.playsInline = true;
    video.muted = local;
    video.setAttribute("aria-label", local ? "Sua prévia" : name);
    video.tabIndex = 0;
    video.title = "Destacar vídeo ou voltar à grade";
    video.setAttribute("role", "button");
    video.onclick = () => {
      const pinned = video.className === "pinned";
      for (const item of ui.querySelectorAll("video")) {
        item.className = "";
        item.setAttribute("aria-pressed", "false");
      }
      if (!pinned) {
        video.className = "pinned";
        video.setAttribute("aria-pressed", "true");
      }
    };
    video.onkeydown = (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        video.click();
      }
    };
    const frame = document.createElement("div");
    frame.className = "video-frame";
    const placeholder = document.createElement("div");
    placeholder.className = "video-placeholder";
    placeholder.setAttribute("aria-live", "polite");
    const initial = document.createElement("span");
    initial.className = "video-placeholder-avatar";
    initial.textContent = name.slice(0, 1).toUpperCase();
    const caption = document.createElement("span");
    caption.textContent = `${name} · Câmera desligada`;
    placeholder.append(initial, caption);
    video.addEventListener?.("loadeddata", () => {
      placeholder.hidden = video.videoWidth > 0;
    });
    frame.append(placeholder, video);
    if (!local) {
      const rotate = document.createElement("button");
      rotate.type = "button";
      rotate.className = "rotate-stream";
      rotate.textContent = "↻ Girar";
      rotate.title = "Girar transmissão 90° à direita";
      rotate.setAttribute("aria-label", rotate.title);
      rotate.onclick = () => {
        const angle = (Number(video.dataset.angle ?? 0) + 90) % 360;
        video.dataset.angle = String(angle);
        video.style.transform = "rotate(" + angle + "deg)";
      };
      frame.append(rotate);
    }
    ui.append(frame);
    return video;
  };
  const preview = tile(true, nickname);
  preview.hidden = true;
  const peers = new Map<
    string,
    {
      data: RTCDataChannel;
      name: string;
      live: boolean;
      videoOn: boolean;
      speaking: boolean;
      pc: RTCPeerConnection;
      view: HTMLVideoElement;
      audio: RTCRtpSender;
      video: RTCRtpSender;
    }
  >();
  const tracks: Partial<Record<Device | "screen" | "game", MediaStreamTrack>> =
    {};
  let closed = false;
  let context: AudioContext | undefined;
  let output: MediaStreamAudioDestinationNode | undefined;
  let meter: AnalyserNode | undefined;
  let speaking = false;
  let sources: MediaStreamAudioSourceNode[] = [];
  function broadcast() {
    for (const { data } of peers.values())
      if (data.readyState === "open")
        data.send(
          JSON.stringify({
            name: nickname,
            live: !!tracks.screen,
            video: !!tracks.video,
            speaking,
          }),
        );
  }
  const samples = new Uint8Array(512);
  const timer = setInterval(() => {
    let next = false;
    if (meter) {
      meter.getByteTimeDomainData(samples);
      next = samples.some((v) => Math.abs(v - 128) > 9);
    }
    if (next !== speaking) {
      speaking = next;
      broadcast();
      report();
    }
  }, 150);
  function mix() {
    sources.forEach((s) => s.disconnect());
    sources = [];
    meter = undefined;
    if (!tracks.audio && !tracks.game) return;
    context ??= new AudioContext();
    void context.resume();
    output ??= context.createMediaStreamDestination();
    for (const track of [tracks.audio, tracks.game]) {
      if (!track) continue;
      const source = context.createMediaStreamSource(new MediaStream([track]));
      sources.push(source);
      source.connect(output);
      if (track === tracks.audio) {
        meter = context.createAnalyser();
        meter.fftSize = 512;
        source.connect(meter);
      }
    }
  }
  const sound = () =>
    tracks.game ? output!.stream.getAudioTracks()[0] : (tracks.audio ?? null);
  let streamSettings: StreamSettings = { quality: "720p", fps: 30 };
  function connectionState() {
    const states = [...peers.values()].map((peer) => peer.pc.connectionState);
    if (states.includes("connected")) return "connected" as const;
    if (states.some((state) => state === "connecting"))
      return "connecting" as const;
    if (states.some((state) => state === "disconnected" || state === "failed"))
      return "reconnecting" as const;
    return "waiting" as const;
  }
  const report = (error?: string) =>
    update({
      audio: !!tracks.audio,
      video: !!tracks.video,
      screen: !!tracks.screen,
      peers: peers.size,
      videoPeers: Array.from(peers.values()).filter(
        (peer) => peer.videoOn || peer.live,
      ).length,
      gameAudio: !!tracks.game,
      speaking,
      participants: Array.from(peers, ([id, p]) => ({
        id,
        name: p.name,
        live: p.live,
        speaking: p.speaking,
        volume: (v: number) => {
          p.view.volume = v;
        },
      })),
      connection: connectionState(),
      source: tracks.screen?.label,
      quality: streamSettings.quality,
      fps: streamSettings.fps,
      error,
    });
  function drop(id: string) {
    const peer = peers.get(id);
    if (!peer) return;
    peers.delete(id);
    peer.pc.close();
    peer.view.parentElement?.remove();
    if (!closed) report();
  }
  function close() {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    void context?.close();
    output?.stream.getTracks().forEach((t) => t.stop());
    Object.values(tracks).forEach((track) => track.stop());
    for (const id of peers.keys()) drop(id);
    preview.srcObject = null;
    ui.remove();
    socket.close();
  }
  signal.addEventListener("abort", close, { once: true });
  const send = (to: string, type: string, value: unknown) => {
    if (socket.readyState === 1)
      socket.send(JSON.stringify({ to, type, value }));
  };
  async function refresh() {
    mix();
    broadcast();
    const image = tracks.screen ?? tracks.video;
    preview.srcObject = image ? new MediaStream([image]) : null;
    preview.hidden = !image;
    const localPlaceholder =
      preview.parentElement?.querySelector<HTMLElement>(".video-placeholder");
    if (localPlaceholder) {
      localPlaceholder.hidden = !!image;
      localPlaceholder.textContent = `${nickname} · ${tracks.screen ? "Tela compartilhada" : "Câmera desligada"}`;
    }
    if (image && typeof preview.play === "function")
      void preview.play().catch(() => {});
    report();
    await Promise.allSettled(
      [...peers.values()].flatMap((p) => [
        p.audio.replaceTrack(sound()).catch(() => {}),
        p.video.replaceTrack(image ?? null).catch(() => {}),
      ]),
    );
  }
  async function toggle(
    device: Device | "screen",
    enable: boolean,
    mode: ShareMode = "screen",
  ) {
    if (enable) {
      if (closed) throw Error("Chamada encerrada");
      if (tracks[device]) return;
      const stream =
        device === "screen"
          ? await navigator.mediaDevices.getDisplayMedia({
              video:
                mode === "game"
                  ? { displaySurface: "window", frameRate: { ideal: 60 } }
                  : true,
              audio: mode === "game",
            })
          : await navigator.mediaDevices.getUserMedia({ [device]: true });
      const track =
        device === "screen"
          ? (stream.getVideoTracks?.()[0] ?? stream.getTracks()[0])
          : stream.getTracks()[0];
      if (closed || tracks[device]) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      if (device === "screen")
        track.contentHint = mode === "game" ? "motion" : "detail";
      if (device === "screen") {
        try {
          await constrainStreamTrack(track, streamSettings);
        } catch (error) {
          stream.getTracks().forEach((item) => item.stop());
          throw error;
        }
      }
      if (closed) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      if (device === "screen" && mode === "game") {
        tracks.game = stream.getAudioTracks?.()[0];
        if (tracks.game)
          tracks.game.onended = () => {
            if (!closed && tracks.screen === track) {
              delete tracks.game;
              void refresh();
            }
          };
      }
      tracks[device] = track;
      track.onended = () => {
        if (!closed && tracks[device] === track) void toggle(device, false);
      };
    } else {
      if (device === "screen") {
        tracks.game?.stop();
        delete tracks.game;
      }
      tracks[device]?.stop();
      delete tracks[device];
    }
    try {
      await refresh();
      if (device === "screen" && enable) await constrainSenders(streamSettings);
    } catch (err) {
      tracks[device]?.stop();
      delete tracks[device];
      if (device === "screen") {
        tracks.game?.stop();
        delete tracks.game;
      }
      await refresh().catch(() => {});
      report("Falha ao atualizar mídia.");
      throw err;
    }
  }
  async function constrainSenders(settings: StreamSettings) {
    const dimensions = qualityDimensions[settings.quality];
    await Promise.allSettled(
      [...peers.values()].map(async ({ video }) => {
        const parameters = video.getParameters();
        const encoding = parameters.encodings?.[0];
        if (!encoding) return;
        encoding.maxBitrate = dimensions.bitrate;
        encoding.maxFramerate = settings.fps;
        await video.setParameters(parameters);
      }),
    );
  }
  async function setStreamSettings(settings: StreamSettings) {
    const previous = streamSettings;
    streamSettings = settings;
    const track = tracks.screen;
    if (!track) {
      report();
      return;
    }
    try {
      await constrainStreamTrack(track, settings);
      await constrainSenders(settings);
      report();
    } catch (error) {
      streamSettings = previous;
      await constrainStreamTrack(track, previous).catch(() => {});
      await constrainSenders(previous).catch(() => {});
      report(
        "Este navegador não conseguiu aplicar essa qualidade. Tente uma opção menor.",
      );
      throw error;
    }
  }
  async function connect(id: string, offer?: RTCSessionDescriptionInit) {
    if (closed || peers.has(id)) return;
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }],
    });
    const view = tile(false, "Participante");
    const remote = new MediaStream();
    view.srcObject = remote;
    pc.ontrack = (e) => {
      remote.addTrack(e.track);
      if (e.track.kind === "video") {
        e.track.addEventListener("unmute", () => {
          if (view.videoWidth > 0) {
            const placeholder =
              view.parentElement?.querySelector<HTMLElement>(
                ".video-placeholder",
              );
            if (placeholder) placeholder.hidden = true;
          }
        });
        e.track.addEventListener("mute", () => {
          const placeholder =
            view.parentElement?.querySelector<HTMLElement>(
              ".video-placeholder",
            );
          if (placeholder) placeholder.hidden = false;
        });
        void view.play().catch(() => {
          view.controls = true;
        });
      }
    };
    pc.onconnectionstatechange = () => {
      report();
      if (pc.connectionState === "failed") {
        drop(id);
        report("Conexão direta indisponível nesta rede.");
      }
    };
    const pending: RTCIceCandidate[] = [];
    let sent = false;
    pc.onicecandidate = ({ candidate }) => {
      if (candidate)
        sent ? send(id, "candidate", candidate) : pending.push(candidate);
    };
    // A resposta deve reutilizar as seções de mídia da oferta remota.
    if (offer) await pc.setRemoteDescription(offer);
    if (closed) {
      pc.close();
      view.parentElement?.remove();
      return;
    }
    function sender(kind: Device) {
      const transceiver =
        pc.getTransceivers().find((t) => t.receiver.track.kind === kind) ??
        pc.addTransceiver(kind);
      transceiver.direction = "sendrecv";
      return transceiver.sender;
    }
    const audio = sender("audio");
    const video = sender("video");
    const data = pc.createDataChannel("voice", { negotiated: true, id: 0 });
    data.onopen = broadcast;
    data.onmessage = (e) => {
      const p = peers.get(id);
      if (!p || typeof e.data !== "string" || e.data.length > 512) return;
      try {
        const state = JSON.parse(e.data);
        if (typeof state.name === "string") p.name = state.name.slice(0, 32);
        if (p.live !== (state.live === true)) {
          p.live = state.live === true;
          view.toggleAttribute("data-live", p.live);
          delete view.dataset.angle;
          view.style.transform = "";
        }
        p.videoOn = state.video === true;
        view.setAttribute("aria-label", p.name);
        const placeholder =
          view.parentElement?.querySelector<HTMLElement>(".video-placeholder");
        if (placeholder) {
          placeholder.textContent = `${p.name} · ${p.live ? "Tela compartilhada" : "Câmera desligada"}`;
          placeholder.hidden = p.videoOn || p.live;
        }
        p.speaking = state.speaking === true;
        report();
      } catch {}
    };
    peers.set(id, {
      pc,
      view,
      audio,
      video,
      data,
      name: "Participante",
      live: false,
      videoOn: false,
      speaking: false,
    });
    report();
    await audio.replaceTrack(sound());
    await video.replaceTrack(tracks.screen ?? tracks.video ?? null);
    if (tracks.screen) await constrainSenders(streamSettings);
    await pc.setLocalDescription(
      offer ? await pc.createAnswer() : await pc.createOffer(),
    );
    send(id, offer ? "answer" : "offer", pc.localDescription);
    sent = true;
    for (const c of pending) send(id, "candidate", c);
  }
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(Error("Tempo de conexão esgotado"));
      close();
    }, 15000);
    socket.onclose = () => {
      clearTimeout(timeout);
      reject(Error("Sala indisponível"));
      close();
      if (!signal.aborted)
        update({
          ...idleMedia,
          error: "Chamada encerrada. Saia e entre novamente.",
        });
    };
    let queue = Promise.resolve();
    socket.onmessage = (e) => {
      queue = queue
        .then(async () => {
          if (closed) return;
          const { type, from, value, peers: ids } = JSON.parse(e.data);
          if (type === "welcome") {
            clearTimeout(timeout);
            resolve();
            report();
            for (const id of ids) await connect(id);
          } else if (type === "offer") await connect(from, value);
          else if (type === "answer")
            await peers.get(from)?.pc.setRemoteDescription(value);
          else if (type === "candidate")
            await peers.get(from)?.pc.addIceCandidate(value);
          else if (type === "leave") drop(from);
        })
        .catch(() => report("Falha ao conectar participante."));
    };
  });
  return {
    ui,
    direct: true,
    toggle,
    setStreamSettings,
    startScreenShare: (mode) => toggle("screen", true, mode),
    stopScreenShare: () => toggle("screen", false),
  };
}
