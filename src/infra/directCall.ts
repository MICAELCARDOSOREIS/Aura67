import type { ShareMode } from "../domain/call";
import {
  audienceQuality,
  LIVE_ROOM_FULL_MESSAGE,
  type CallRole,
} from "../domain/live";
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
  /** Espectadores somente-recepção assistindo à live. */
  audience?: number;
  role?: CallRole;
  videoPeers?: number;
  gameAudio?: boolean;
  speaking?: boolean;
  participants?: {
    id: string;
    name: string;
    live: boolean;
    speaking: boolean;
    role?: CallRole;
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
  role: CallRole = "participant",
): Promise<CallSession> {
  const audience = role === "audience";
  signal.throwIfAborted();
  const socket = new WebSocket(gateway, ["aura67", token]);
  const ui = document.createElement("div");
  ui.className = "direct-grid";
  // A grade se distribui por contagem (CSS em app/styles/call.css):
  // 1 tile por participante, sempre — câmera desligada vira placeholder
  // dentro do próprio tile, nunca um segundo cartão nem tile sumido.
  ui.setAttribute("data-count", "1");
  ui.setAttribute("data-live-count", "0");
  type Tile = {
    frame: HTMLDivElement;
    video: HTMLVideoElement;
    setName: (name: string) => void;
    setPlaceholder: (visible: boolean, state: string) => void;
    setLive: (live: boolean) => void;
    setSpeaking: (speaking: boolean) => void;
    setPinned: (pinned: boolean) => void;
  };
  const tiles: Tile[] = [];
  let pinnedTile: Tile | undefined;
  const tile = (local: boolean, initialName: string): Tile => {
    let name = initialName;
    let live = false;
    let pinned = false;
    const video = document.createElement("video");
    video.autoplay = true;
    video.playsInline = true;
    video.muted = local;
    video.tabIndex = 0;
    video.setAttribute("role", "button");
    video.setAttribute("aria-pressed", "false");
    const frame = document.createElement("div");
    frame.className = "video-frame";
    frame.setAttribute("data-local", String(local));
    frame.setAttribute("data-live", "false");
    frame.setAttribute("data-pinned", "false");
    frame.setAttribute("data-speaking", "false");
    // Placeholder estruturado (avatar + nome + estado). Atualizar só os
    // nós filhos: textContent no placeholder apagava o avatar.
    const placeholder = document.createElement("div");
    placeholder.className = "video-placeholder";
    placeholder.setAttribute("aria-live", "polite");
    const avatar = document.createElement("span");
    avatar.className = "video-placeholder-avatar";
    avatar.setAttribute("aria-hidden", "true");
    const nameEl = document.createElement("span");
    nameEl.className = "video-placeholder-name";
    const stateEl = document.createElement("span");
    stateEl.className = "video-placeholder-state";
    stateEl.textContent = "Câmera desligada";
    placeholder.append(avatar, nameEl, stateEl);
    // Etiqueta sobre o vídeo (some quando o placeholder está visível).
    const chip = document.createElement("span");
    chip.className = "video-name";
    chip.setAttribute("aria-hidden", "true");
    const pinButton = document.createElement("button");
    pinButton.type = "button";
    pinButton.className = "pin-stream";
    pinButton.textContent = "Destacar";
    pinButton.setAttribute("aria-pressed", "false");
    const updateLabels = () => {
      avatar.textContent = (Array.from(name.trim())[0] ?? "?").toUpperCase();
      nameEl.textContent = name;
      chip.textContent = live ? `${name} · AO VIVO` : name;
      video.setAttribute("aria-label", local ? "Sua prévia" : name);
      video.title = pinned
        ? "Voltar à grade"
        : "Destacar vídeo ou voltar à grade";
      pinButton.textContent = pinned ? "Grade" : "Destacar";
      pinButton.setAttribute(
        "aria-label",
        pinned ? `Voltar ${name} à grade` : `Destacar ${name}`,
      );
      pinButton.title = pinButton.getAttribute?.("aria-label") ?? "";
    };
    const api: Tile = {
      frame,
      video,
      setName: (next) => {
        name = next;
        updateLabels();
      },
      setPlaceholder: (visible, state) => {
        placeholder.hidden = !visible;
        stateEl.textContent = state;
      },
      setLive: (next) => {
        live = next;
        frame.setAttribute("data-live", String(next));
        if (next) video.setAttribute("data-live", "");
        else video.removeAttribute?.("data-live");
        updateLabels();
      },
      setSpeaking: (next) =>
        frame.setAttribute("data-speaking", String(next)),
      setPinned: (next) => {
        pinned = next;
        frame.setAttribute("data-pinned", String(next));
        video.className = next ? "pinned" : "";
        video.setAttribute("aria-pressed", String(next));
        pinButton.setAttribute("aria-pressed", String(next));
        updateLabels();
      },
    };
    const togglePin = () => {
      const next = pinnedTile === api ? undefined : api;
      pinnedTile = next;
      for (const item of tiles) item.setPinned(item === next);
    };
    video.onclick = togglePin;
    // O placeholder cobre o vídeo: sem isto, tile sem câmera não destacava.
    placeholder.onclick = togglePin;
    pinButton.onclick = (event) => {
      event.stopPropagation();
      togglePin();
    };
    video.onkeydown = (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        togglePin();
      }
    };
    updateLabels();
    const extras: HTMLElement[] = [chip, pinButton];
    if (!local) {
      const rotate = document.createElement("button");
      rotate.type = "button";
      rotate.className = "rotate-stream";
      rotate.textContent = "↻ Girar";
      rotate.title = "Girar transmissão 90° à direita";
      rotate.setAttribute("aria-label", rotate.title);
      rotate.onclick = (event) => {
        event.stopPropagation();
        const angle = (Number(video.dataset.angle ?? 0) + 90) % 360;
        video.dataset.angle = String(angle);
        video.style.transform = "rotate(" + angle + "deg)";
      };
      extras.push(rotate);
    }
    frame.append(video, placeholder, ...extras);
    tiles.push(api);
    ui.append(frame);
    return api;
  };
  const removeTile = (item: Tile) => {
    if (pinnedTile === item) pinnedTile = undefined;
    const index = tiles.indexOf(item);
    if (index >= 0) tiles.splice(index, 1);
    item.frame.remove();
  };
  const localTile = tile(true, nickname);
  const preview = localTile.video;
  preview.hidden = true;
  const peers = new Map<
    string,
    {
      data: RTCDataChannel;
      name: string;
      role: CallRole;
      live: boolean;
      videoOn: boolean;
      speaking: boolean;
      pc: RTCPeerConnection;
      view: HTMLVideoElement;
      tile: Tile;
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
        data.send(JSON.stringify({
          name: nickname,
          role,
          live: !!tracks.screen,
          video: !!tracks.video,
          speaking,
        }));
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
  const report = (error?: string) => {
    ui.setAttribute("data-count", String(peers.size + 1));
    ui.setAttribute(
      "data-live-count",
      String(
        (tracks.screen ? 1 : 0) +
          [...peers.values()].filter((peer) => peer.live).length,
      ),
    );
    localTile.setSpeaking(speaking);
    for (const peer of peers.values()) peer.tile.setSpeaking(peer.speaking);
    update({
      audio: !!tracks.audio,
      video: !!tracks.video,
      screen: !!tracks.screen,
      peers: peers.size,
      audience: [...peers.values()].filter((peer) => peer.role === "audience")
        .length,
      role,
      videoPeers: [...peers.values()].filter(
        (peer) => peer.videoOn || peer.live,
      ).length,
      gameAudio: !!tracks.game,
      speaking,
      participants: Array.from(peers, ([id, p]) => ({
        id,
        name: p.name,
        live: p.live,
        role: p.role,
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
  };
  function drop(id: string) {
    const peer = peers.get(id);
    if (!peer) return;
    peers.delete(id);
    peer.pc.close();
    removeTile(peer.tile);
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
    localTile.setLive(!!tracks.screen);
    localTile.setPlaceholder(
      !image,
      audience
        ? "Você está assistindo"
        : tracks.screen
          ? "Tela compartilhada"
          : "Câmera desligada",
    );
    if (image && typeof preview.play === "function") void preview.play().catch(() => {});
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
    if (audience && enable)
      throw Error("Na audiência você só assiste: câmera, microfone e tela ficam desligados.");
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
    // Live no mesh: cada espectador é uma cópia no upload do anfitrião.
    // A qualidade cai em degraus com a audiência para a sala não travar
    // nem ficar travada em poucos espectadores (ver domain/live.ts).
    const viewers = [...peers.values()].filter(
      (peer) => peer.role === "audience",
    ).length;
    const adaptive = tracks.screen ? audienceQuality(viewers) : null;
    await Promise.allSettled(
      [...peers.values()].map(async ({ video }) => {
        const parameters = video.getParameters();
        const encoding = parameters.encodings?.[0];
        if (!encoding) return;
        encoding.maxBitrate = adaptive
          ? Math.min(dimensions.bitrate, adaptive.maxBitrate)
          : dimensions.bitrate;
        encoding.maxFramerate = adaptive
          ? Math.min(settings.fps, adaptive.maxFramerate)
          : settings.fps;
        encoding.scaleResolutionDownBy = adaptive
          ? adaptive.scaleResolutionDownBy
          : 1;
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
  async function connect(id: string, offer?: RTCSessionDescriptionInit, peerRole: CallRole = "participant") {
    if (closed || peers.has(id)) return;
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }],
    });
    const peerTile = tile(false, "Participante");
    const view = peerTile.video;
    const remote = new MediaStream();
    view.srcObject = remote;
    pc.ontrack = (e) => {
      remote.addTrack(e.track);
      if (e.track.kind === "video") {
        e.track.addEventListener("unmute", () => {
          if (view.videoWidth > 0)
            peerTile.setPlaceholder(
              false,
              peers.get(id)?.live ? "Tela compartilhada" : "Câmera desligada",
            );
        });
        e.track.addEventListener("mute", () => {
          peerTile.setPlaceholder(
            true,
            peers.get(id)?.live ? "Tela compartilhada" : "Câmera desligada",
          );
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
      removeTile(peerTile);
      return;
    }
    function sender(kind: Device) {
      const transceiver =
        pc.getTransceivers().find((t) => t.receiver.track.kind === kind) ??
        pc.addTransceiver(kind);
      // Audiência é somente-recepção de verdade: nem transceiver de envio.
      transceiver.direction = audience ? "recvonly" : "sendrecv";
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
        if (["host", "audience", "participant"].includes(state.role)) {
          const changed = p.role !== state.role;
          p.role = state.role;
          if (changed && tracks.screen) void constrainSenders(streamSettings);
        }
        if (p.live !== (state.live === true)) {
          p.live = state.live === true;
          delete view.dataset.angle;
          view.style.transform = "";
        }
        p.videoOn = state.video === true;
        if (audience && p.live && pinnedTile !== p.tile) {
          pinnedTile = p.tile;
          for (const item of tiles) item.setPinned(item === p.tile);
        }
        p.tile.setName(p.name);
        p.tile.setLive(p.live);
        p.tile.setPlaceholder(
          !(p.videoOn || p.live),
          p.live ? "Tela compartilhada" : "Câmera desligada",
        );
        p.speaking = state.speaking === true;
        report();
      } catch {}
    };
    peers.set(id, {
      pc,
      view,
      tile: peerTile,
      audio,
      video,
      data,
      name: "Participante",
      role: peerRole,
      live: false,
      videoOn: false,
      speaking: false,
    });
    report();
    if (!audience) {
      await audio.replaceTrack(sound());
      await video.replaceTrack(tracks.screen ?? tracks.video ?? null);
    }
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
    let welcomed = false;
    socket.onclose = () => {
      clearTimeout(timeout);
      reject(Error(welcomed ? "Sala indisponível" : LIVE_ROOM_FULL_MESSAGE));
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
          const { type, from, value, peers: ids, peerRoles, role: joinedRole } =
            JSON.parse(e.data);
          if (type === "welcome") {
            welcomed = true;
            clearTimeout(timeout);
            resolve();
            report();
            for (const id of ids)
              await connect(id, undefined, peerRoles?.[id] ?? "participant");
          } else if (type === "joined") {
            // Papel de quem chegou antes da mídia abrir: contagem de
            // audiência e qualidade adaptativa já reagem.
            const known = peers.get(from);
            if (known && ["host", "audience", "participant"].includes(joinedRole)) {
              known.role = joinedRole;
              if (tracks.screen) void constrainSenders(streamSettings);
              report();
            }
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
    role,
    toggle,
    setStreamSettings,
    startScreenShare: (mode) => toggle("screen", true, mode),
    stopScreenShare: () => toggle("screen", false),
  };
}
