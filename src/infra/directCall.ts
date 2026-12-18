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
  connection: "waiting",
  quality: "720p",
  fps: 30,
};

export async function directCall(
  gateway: string,
  token: string,
  signal: AbortSignal,
  update: (state: MediaState) => void,
): Promise<CallSession> {
  signal.throwIfAborted();
  const socket = new WebSocket(gateway, ["aura67", token]);
  const ui = document.createElement("div");
  ui.className = "direct-grid";
  const tile = (local: boolean) => {
    const video = document.createElement("video");
    video.autoplay = true;
    video.playsInline = true;
    video.muted = local;
    video.setAttribute("aria-label", local ? "Sua prévia" : "Participante");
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
    video.onkeydown = event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        video.click();
      }
    };
    ui.append(video);
    return video;
  };
  const preview = tile(true);
  preview.hidden = true;
  const peers = new Map<
    string,
    {
      pc: RTCPeerConnection;
      view: HTMLVideoElement;
      audio: RTCRtpSender;
      video: RTCRtpSender;
    }
  >();
  const tracks: Partial<Record<Device | "screen", MediaStreamTrack>> = {};
  let closed = false;
  let streamSettings: StreamSettings = { quality: "720p", fps: 30 };
  function connectionState() {
    const states = [...peers.values()].map((peer) => peer.pc.connectionState);
    if (states.includes("connected")) return "connected" as const;
    if (states.some((state) => state === "connecting")) return "connecting" as const;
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
    peer.view.remove();
    if (!closed) report();
  }
  function close() {
    if (closed) return;
    closed = true;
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
    const image = tracks.screen ?? tracks.video;
    preview.srcObject = image ? new MediaStream([image]) : null;
    preview.hidden = !image;
    report();
    await Promise.all(
      [...peers.values()].flatMap((p) => [
        p.audio.replaceTrack(tracks.audio ?? null),
        p.video.replaceTrack(image ?? null),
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
              audio: false,
            })
          : await navigator.mediaDevices.getUserMedia({ [device]: true });
      const track = stream.getTracks()[0];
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
      tracks[device] = track;
      track.onended = () => {
        if (!closed && tracks[device] === track) void toggle(device, false);
      };
    } else {
      tracks[device]?.stop();
      delete tracks[device];
    }
    try {
      await refresh();
      if (device === "screen" && enable) await constrainSenders(streamSettings);
    } catch (err) {
      tracks[device]?.stop();
      delete tracks[device];
      report("Falha ao atualizar mídia.");
      throw err;
    }
  }
  async function constrainSenders(settings: StreamSettings) {
    const dimensions = qualityDimensions[settings.quality];
    await Promise.allSettled([...peers.values()].map(async ({ video }) => {
      const parameters = video.getParameters();
      const encoding = parameters.encodings?.[0];
      if (!encoding) return;
      encoding.maxBitrate = dimensions.bitrate;
      encoding.maxFramerate = settings.fps;
      await video.setParameters(parameters);
    }));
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
      report("Este navegador não conseguiu aplicar essa qualidade. Tente uma opção menor.");
      throw error;
    }
  }
  async function connect(id: string, offer?: RTCSessionDescriptionInit) {
    if (closed || peers.has(id)) return;
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }],
    });
    const view = tile(false);
    const remote = new MediaStream();
    view.srcObject = remote;
    pc.ontrack = (e) => {
      remote.addTrack(e.track);
      void view.play().catch(() => {
        view.controls = true;
      });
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
      view.remove();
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
    peers.set(id, { pc, view, audio, video });
    report();
    await audio.replaceTrack(tracks.audio ?? null);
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
    toggle,
    setStreamSettings,
    startScreenShare: (mode) => toggle("screen", true, mode),
    stopScreenShare: () => toggle("screen", false),
  };
}
