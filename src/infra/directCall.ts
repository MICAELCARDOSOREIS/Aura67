import type { ShareMode } from "../domain/call";
import { audienceQuality, LIVE_ROOM_FULL_MESSAGE,
  type CallRole } from "../domain/live";
import type { CallSession } from "./call";
import { readEnvironmentHints, type ConnectionLevel,
  type TransmissionKind } from "../domain/mediaQuality";
import {
  createAdaptivePeer, createRecoveryController, dataSaverWarning,
  type AdaptivePeer, type RecoveryController, type RecoveryCounts,
} from "./adaptiveCall";
import {
  clampFacecamPip, defaultFacecamPip, facecamEncoding, facecamPipFromDrag,
  facecamPipSizeFromDrag, nextFacecamPipCorner, parseFacecamPip,
  selectVideoTracks, type FacecamPipPosition,
} from "./facecam";
export {
  clampFacecamPip, defaultFacecamPip, facecamEncoding, facecamPipFromDrag,
  facecamPipSizeFromDrag, nextFacecamPipCorner, parseFacecamPip,
  screenShareStatusText, selectVideoTracks, type FacecamPipPosition,
} from "./facecam";
export type Device = "audio" | "video";
export type StreamQuality = "480p" | "720p" | "1080p";
export type StreamSettings = { quality: StreamQuality; fps: 15 | 30 | 60 };
const qualityDimensions: Record<StreamQuality,
  { width: number; height: number; bitrate: number }> = {
  "480p": { width: 854, height: 480, bitrate: 1_000_000 },
  "720p": { width: 1280, height: 720, bitrate: 2_500_000 },
  "1080p": { width: 1920, height: 1080, bitrate: 4_500_000 },
};
export type MediaState = {
  audio: boolean;
  video: boolean;
  screen: boolean;
  /** Tela + câmera ao mesmo tempo (câmera em PiP sobre a tela). */
  facecam?: boolean;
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
    /** Câmera do participante ligada (facecam quando também compartilha). */
    video?: boolean;
    speaking: boolean;
    role?: CallRole;
    volume: (value: number) => void;
  }[];
  connection: "waiting" | "connecting" | "connected" | "reconnecting";
  /** Nível/motivo do indicador (pior peer; reconectando/sem-rede vencem). */
  connectionLevel?: ConnectionLevel | "reconectando" | "sem-rede";
  connectionReason?: string;
  /** Aviso de economia em dados móveis (saveData/2G/3G), quando houver. */
  networkWarning?: string;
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
  audio: false, video: false, screen: false, facecam: false,
  peers: 0, videoPeers: 0, connection: "waiting", quality: "720p", fps: 30,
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
    pip: HTMLDivElement;
    setName: (name: string) => void;
    setPlaceholder: (visible: boolean, state: string) => void;
    setLive: (live: boolean) => void;
    setSpeaking: (speaking: boolean) => void;
    setPinned: (pinned: boolean) => void;
    /** Câmera em PiP sobre a tela; track nula/oculto quando não há facecam. */
    setFacecam: (track: MediaStreamTrack | null, label: string) => void;
  };
  const tiles: Tile[] = [];
  let pinnedTile: Tile | undefined;
  // PiP da facecam: posição/tamanho compartilhados por todos os tiles e
  // persistidos localmente (só preferência visual, nenhum dado de mídia).
  const pipStorageKey = "aura67:facecam-pip";
  let pipPosition = parseFacecamPip(
    (() => {
      try {
        return globalThis.localStorage?.getItem(pipStorageKey) ?? null;
      } catch {
        return null;
      }
    })(),
  );
  const pipElements = new Set<HTMLDivElement>();
  const applyPipPosition = () => {
    for (const pip of pipElements) {
      if (!pip.style) continue;
      pip.style.left = `${pipPosition.x * 100}%`;
      pip.style.top = `${pipPosition.y * 100}%`;
      pip.style.width = `${pipPosition.size}%`;
      pip.style.transform = `translate(${-pipPosition.x * 100}%, ${-pipPosition.y * 100}%)`;
    }
  };
  const updatePipPosition = (next: FacecamPipPosition, persist = true) => {
    pipPosition = clampFacecamPip(next);
    applyPipPosition();
    if (!persist) return;
    try {
      globalThis.localStorage?.setItem(pipStorageKey, JSON.stringify(pipPosition));
    } catch {}
  };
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
    // PiP da facecam (câmera sobre a tela): arrastável por mouse/toque,
    // toque sem arrastar alterna o canto, alça no canto redimensiona e
    // o teclado move (setas), alterna o canto (Enter/Espaço) e
    // redimensiona (+/-). Começa oculto; setFacecam controla a exibição.
    const pip = document.createElement("div");
    pip.className = "facecam-pip";
    pip.hidden = true;
    pip.tabIndex = 0;
    pip.setAttribute("role", "group");
    pip.setAttribute("data-local", String(local));
    pip.setAttribute("data-dragging", "false");
    const pipVideo = document.createElement("video");
    pipVideo.autoplay = true;
    pipVideo.playsInline = true;
    pipVideo.muted = true;
    pipVideo.setAttribute("aria-hidden", "true");
    pipVideo.tabIndex = -1;
    const pipLabel = document.createElement("span");
    pipLabel.className = "facecam-pip-label";
    pipLabel.setAttribute("aria-hidden", "true");
    const pipResize = document.createElement("button");
    pipResize.type = "button";
    pipResize.className = "facecam-pip-resize";
    pipResize.textContent = "⤡";
    pipResize.setAttribute("aria-label", "Redimensionar a câmera sobre a tela");
    pipResize.title = "Arraste para redimensionar a câmera";
    pip.append(pipVideo, pipLabel, pipResize);
    pipElements.add(pip);
    let facecamTrack: MediaStreamTrack | null = null;
    let facecamVisible = false;
    let facecamName = initialName;
    const updatePipLabel = () => {
      pipLabel.textContent = facecamName;
      pip.setAttribute(
        "aria-label",
        `Câmera de ${facecamName} sobre a tela. Arraste para mover, toque para alternar o canto.`,
      );
    };
    updatePipLabel();
    applyPipPosition();
    const updateLabels = () => {
      avatar.textContent = (Array.from(name.trim())[0] ?? "?").toUpperCase();
      nameEl.textContent = name;
      chip.textContent = live ? `${name} · AO VIVO` : name;
      video.setAttribute(
        "aria-label",
        local
          ? facecamVisible
            ? "Sua tela compartilhada, com sua câmera sobre ela"
            : "Sua prévia"
          : facecamVisible
            ? `${name} compartilhando a tela, com a câmera sobre ela`
            : name,
      );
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
      pip,
      setName: (next) => {
        name = next;
        if (!local) facecamName = next;
        updateLabels();
        updatePipLabel();
      },
      setFacecam: (track, label) => {
        facecamName = label;
        facecamVisible = Boolean(track);
        updatePipLabel();
        updateLabels();
        pip.hidden = !track;
        if (track !== facecamTrack) {
          facecamTrack = track;
          pipVideo.srcObject = track ? new MediaStream([track]) : null;
          if (track && typeof pipVideo.play === "function")
            void pipVideo.play().catch(() => {});
        }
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
    let pipDrag:
      | {
          pointerId: number;
          startX: number;
          startY: number;
          start: FacecamPipPosition;
          moved: boolean;
          resize: boolean;
        }
      | undefined;
    let suppressPipClick = false;
    const pipPointerDown = (resize: boolean) => (event: PointerEvent) => {
      event.stopPropagation();
      pipDrag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        start: { ...pipPosition },
        moved: false,
        resize,
      };
      pip.setAttribute("data-dragging", "true");
      try {
        pip.setPointerCapture?.(event.pointerId);
      } catch {}
    };
    pip.onpointerdown = pipPointerDown(false);
    pipResize.onpointerdown = pipPointerDown(true);
    pipResize.onclick = (event) => event.stopPropagation();
    pip.onpointermove = (event) => {
      if (!pipDrag || event.pointerId !== pipDrag.pointerId) return;
      const dx = event.clientX - pipDrag.startX;
      const dy = event.clientY - pipDrag.startY;
      if (Math.hypot(dx, dy) > 6) pipDrag.moved = true;
      if (!pipDrag.moved) return;
      const frameRect = frame.getBoundingClientRect?.();
      const pipRect = pip.getBoundingClientRect?.();
      if (!frameRect) return;
      updatePipPosition(
        pipDrag.resize
          ? facecamPipSizeFromDrag(pipDrag.start, dx, frameRect.width)
          : facecamPipFromDrag(
              pipDrag.start,
              dx,
              dy,
              frameRect.width - (pipRect?.width ?? 0),
              frameRect.height - (pipRect?.height ?? 0),
            ),
        false,
      );
    };
    const pipPointerEnd = (event: PointerEvent) => {
      if (!pipDrag || event.pointerId !== pipDrag.pointerId) return;
      const { moved, resize } = pipDrag;
      pipDrag = undefined;
      pip.setAttribute("data-dragging", "false");
      suppressPipClick = true;
      if (moved) updatePipPosition(pipPosition);
      else if (!resize) updatePipPosition(nextFacecamPipCorner(pipPosition));
    };
    pip.onpointerup = pipPointerEnd;
    pip.onpointercancel = pipPointerEnd;
    pip.onclick = (event) => {
      event.stopPropagation();
      // Clique sintético (tecnologia assistiva) sem pointer: alterna o canto.
      if (suppressPipClick) {
        suppressPipClick = false;
        return;
      }
      updatePipPosition(nextFacecamPipCorner(pipPosition));
    };
    pip.onkeydown = (event) => {
      const step = event.shiftKey ? 0.15 : 0.05;
      if (event.key === "Enter" || event.key === " ")
        updatePipPosition(nextFacecamPipCorner(pipPosition));
      else if (event.key === "ArrowLeft")
        updatePipPosition({ ...pipPosition, x: pipPosition.x - step });
      else if (event.key === "ArrowRight")
        updatePipPosition({ ...pipPosition, x: pipPosition.x + step });
      else if (event.key === "ArrowUp")
        updatePipPosition({ ...pipPosition, y: pipPosition.y - step });
      else if (event.key === "ArrowDown")
        updatePipPosition({ ...pipPosition, y: pipPosition.y + step });
      else if (event.key === "+" || event.key === "=")
        updatePipPosition({ ...pipPosition, size: pipPosition.size + 4 });
      else if (event.key === "-")
        updatePipPosition({ ...pipPosition, size: pipPosition.size - 4 });
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    updateLabels();
    const extras: HTMLElement[] = [chip, pinButton, pip];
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
    pipElements.delete(item.pip);
    item.frame.remove();
  };
  const localTile = tile(true, nickname);
  const preview = localTile.video;
  preview.hidden = true;
  type Peer = {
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
    /** Fluxo principal: tela quando compartilhando, senão a câmera. */
    video: RTCRtpSender;
    mainTransceiver: RTCRtpTransceiver;
    /** Segundo fluxo (facecam), criado sob demanda tela+câmera. */
    facecam?: RTCRtpSender;
    facecamTransceiver?: RTCRtpTransceiver;
    facecamTrack?: MediaStreamTrack | null;
    mainTrack?: MediaStreamTrack | null;
    /** Perfect negotiation: quem respondeu à oferta inicial é o polite. */
    polite: boolean;
    adaptive?: AdaptivePeer; recovery?: RecoveryController;
    connectionLevel?: ConnectionLevel; connectionReason?: string;
    reconnectStatus?: "conectado" | "reconectando" | "sem-rede" | "encerrado";
    makingOffer: boolean;
    ignoreOffer: boolean;
    pendingRenegotiation: boolean;
    pendingIceRestart?: boolean;
    initialSent: boolean;
  };
  const peers = new Map<string, Peer>();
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
  let hidden = typeof document !== "undefined" &&
    (document.hidden === true || document.visibilityState === "hidden");
  let networkWarning = dataSaverWarning(readEnvironmentHints().network);
  let shareMode: ShareMode = "screen"; // jogo sem áudio continua perfil game
  function connectionState() {
    const states = [...peers.values()].map((peer) => peer.pc.connectionState);
    if (states.includes("connected")) return "connected" as const;
    if (states.some((state) => state === "connecting"))
      return "connecting" as const;
    if (states.some((state) => state === "disconnected" || state === "failed"))
      return "reconnecting" as const;
    return "waiting" as const;
  }
  function connectionIndicator(): Pick<MediaState, "connectionLevel" | "connectionReason"> {
    const list = [...peers.values()];
    const down = list.find((peer) => peer.reconnectStatus === "sem-rede")
      ?? list.find((peer) => peer.reconnectStatus === "reconectando");
    if (down) return { connectionLevel: down.reconnectStatus as "sem-rede" | "reconectando",
      connectionReason: down.connectionReason };
    const order: ConnectionLevel[] = ["boa", "oscilando", "fraca", "critica"];
    const worst = list.filter((peer) => peer.connectionLevel)
      .sort((a, b) => order.indexOf(b.connectionLevel!) - order.indexOf(a.connectionLevel!))[0];
    return worst ? { connectionLevel: worst.connectionLevel,
      connectionReason: worst.connectionReason } : {};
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
      facecam: selectVideoTracks(tracks.screen, tracks.video).facecamActive,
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
        video: p.videoOn,
        role: p.role,
        speaking: p.speaking,
        volume: (v: number) => {
          p.view.volume = v;
        },
      })),
      connection: connectionState(),
      ...connectionIndicator(), networkWarning,
      quality: streamSettings.quality,
      fps: streamSettings.fps,
      error,
    });
  };
  function drop(id: string) {
    const peer = peers.get(id);
    if (!peer) return;
    peers.delete(id);
    peer.adaptive?.stop();
    peer.recovery?.stop();
    peer.pc.close();
    removeTile(peer.tile);
    for (const rest of peers.values()) void rest.adaptive?.refresh();
    if (!closed) report();
  }
  function close() {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    document.removeEventListener?.("visibilitychange", onVisibility);
    globalThis.removeEventListener?.("online", onOnlineChange);
    globalThis.removeEventListener?.("offline", onOnlineChange);
    networkInfo?.removeEventListener?.("change", onOnlineChange);
    void context?.close();
    output?.stream.getTracks().forEach((t) => t.stop());
    Object.values(tracks).forEach((track) => track.stop());
    for (const id of peers.keys()) drop(id);
    preview.srcObject = null;
    ui.remove();
    socket.close();
  }
  // Economia celular: ocultar reduz o degrau (camada no adaptiveCall) e
  // pausa só a prévia local; voltar restaura. Vídeo remoto não pausa: o
  // mesmo elemento carrega o áudio, que nunca pausa por visibilidade.
  const onVisibility = () => {
    hidden = document.hidden === true || document.visibilityState === "hidden";
    if (hidden) preview.pause?.();
    else if (preview.srcObject) void preview.play?.().catch(() => {});
    for (const peer of peers.values()) void peer.adaptive?.refresh();
    report();
  };
  const onOnlineChange = () => {
    networkWarning = dataSaverWarning(readEnvironmentHints().network);
    for (const peer of peers.values()) peer.recovery?.handleStateChange();
    report();
  };
  document.addEventListener?.("visibilitychange", onVisibility);
  globalThis.addEventListener?.("online", onOnlineChange);
  globalThis.addEventListener?.("offline", onOnlineChange);
  const networkInfo = (globalThis.navigator as { connection?: EventTarget } | undefined)?.connection;
  networkInfo?.addEventListener?.("change", onOnlineChange);
  signal.addEventListener("abort", close, { once: true });
  const send = (to: string, type: string, value: unknown) => {
    if (socket.readyState === 1)
      socket.send(JSON.stringify({ to, type, value }));
  };
  /**
   * Renegociação pela sinalização existente (offer/answer/candidate).
   * Perfect negotiation simplificado: em colisão, o peer polite (quem
   * respondeu à oferta inicial) faz rollback e aceita a oferta remota;
   * o impolite ignora a oferta remota e mantém a sua.
   */
  async function renegotiate(id: string, peer: Peer, iceRestart = false) {
    if (closed) return;
    iceRestart = iceRestart || Boolean(peer.pendingIceRestart);
    if (!peer.initialSent || peer.makingOffer || peer.pc.signalingState !== "stable") {
      peer.pendingRenegotiation = true;
      peer.pendingIceRestart = iceRestart;
      return;
    }
    peer.pendingIceRestart = false;
    peer.makingOffer = true;
    try {
      const offer = await peer.pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
      await peer.pc.setLocalDescription(peer.adaptive?.withOpus(offer) ?? offer);
      send(id, "offer", peer.pc.localDescription);
    } catch {
      peer.pendingRenegotiation = true;
    } finally {
      peer.makingOffer = false;
    }
  }
  /** Contexto do motor adaptativo: tetos antigos viram teto, não destino. */
  function adaptiveContext(peer: Peer) {
    const audienceCount = [...peers.values()].filter((item) => item.role === "audience").length;
    const kind: TransmissionKind = audience
      ? peer.live ? "screen" : "camera"
      : tracks.screen ? (shareMode === "game" ? "game" : "screen") : "camera";
    const dimensions = qualityDimensions[streamSettings.quality];
    const byAudience = tracks.screen ? audienceQuality(audienceCount) : null;
    return { kind, viewers: Math.max(1, peers.size), publishing: !audience,
      hidden, hints: readEnvironmentHints(),
      mainCeiling: byAudience && {
        maxBitrate: Math.min(dimensions.bitrate, byAudience.maxBitrate),
        maxFramerate: Math.min(streamSettings.fps, byAudience.maxFramerate),
        scaleResolutionDownBy: byAudience.scaleResolutionDownBy },
      facecamCeiling: facecamEncoding(tracks.video?.getSettings?.().height, audienceCount) };
  }
  /**
   * Garante o segundo sender de vídeo (facecam) neste peer. Criado uma
   * única vez, quando tela+câmera estão ligadas; depois só replaceTrack.
   * Audiência nunca cria: ela adota o transceiver da oferta como recvonly.
   */
  async function ensureFacecamSender(id: string, peer: Peer) {
    const { facecam } = selectVideoTracks(tracks.screen, tracks.video);
    if (audience || !facecam) return;
    // Respondendo à oferta inicial: nunca m-line extra na resposta —
    // cria o segundo fluxo logo após responder, via renegociação.
    if (!peer.facecam && !peer.initialSent && peer.polite) {
      peer.pendingRenegotiation = true;
      return;
    }
    if (!peer.facecam) {
      const transceiver = peer.pc.addTransceiver("video");
      transceiver.direction = "sendrecv";
      peer.facecamTransceiver = transceiver;
      peer.facecam = transceiver.sender;
      await peer.facecam.replaceTrack(facecam).catch(() => {});
      await peer.adaptive?.refresh();
      await renegotiate(id, peer);
      return;
    }
    await peer.facecam.replaceTrack(facecam).catch(() => {});
    await peer.adaptive?.refresh();
  }
  async function refresh() {
    mix();
    broadcast();
    const { main: image, facecam } = selectVideoTracks(
      tracks.screen,
      tracks.video,
    );
    preview.srcObject = image ? new MediaStream([image]) : null;
    preview.hidden = !image;
    localTile.setLive(!!tracks.screen);
    localTile.setFacecam(facecam, "Você");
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
      [...peers.entries()].flatMap(([id, p]) => [
        p.audio.replaceTrack(sound()).catch(() => {}),
        p.video.replaceTrack(image ?? null).catch(() => {}),
        // Facecam: cria o segundo fluxo se preciso, senão só troca a track
        // (null quando tela ou câmera desligam — sem renegociar).
        facecam
          ? ensureFacecamSender(id, p)
          : (p.facecam?.replaceTrack(null).catch(() => {}) ??
            Promise.resolve()),
      ]),
    );
    await Promise.allSettled([...peers.values()].map((p) => p.adaptive?.refresh()));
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
      if (device === "screen") shareMode = mode;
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
  // Degrau adaptativo + tetos (usuário/audiência/facecam) no adaptiveCall.
  async function constrainSenders(_settings: StreamSettings) {
    await Promise.allSettled([...peers.values()].map((peer) => peer.adaptive?.refresh()));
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
  /** PiP remoto só aparece com tela + câmera do outro lado e track ativa. */
  function updateRemoteFacecam(peer: Peer) {
    const track =
      peer.live && peer.videoOn && peer.facecamTrack && !peer.facecamTrack.muted
        ? peer.facecamTrack
        : null;
    peer.tile.setFacecam(track, peer.name);
  }
  /**
   * Adota o segundo transceiver de vídeo vindo numa oferta (facecam do
   * outro lado). Participante pode enviar a própria facecam de volta pelo
   * mesmo transceiver; audiência fica recvonly de verdade.
   */
  async function adoptFacecamTransceiver(peer: Peer) {
    if (peer.facecamTransceiver) return;
    const transceiver = peer.pc
      .getTransceivers()
      .find(
        (item) =>
          item.receiver.track.kind === "video" &&
          item !== peer.mainTransceiver,
      );
    if (!transceiver) return;
    transceiver.direction = audience ? "recvonly" : "sendrecv";
    peer.facecamTransceiver = transceiver;
    peer.facecam = transceiver.sender;
    const { facecam } = selectVideoTracks(tracks.screen, tracks.video);
    if (!audience) {
      await peer.facecam.replaceTrack(facecam).catch(() => {});
      if (facecam) await peer.adaptive?.refresh();
    }
  }
  /** Oferta de renegociação num peer já conectado (ex.: facecam ligou). */
  async function handleRenegotiationOffer(
    id: string,
    peer: Peer,
    offer: RTCSessionDescriptionInit,
  ) {
    const collision =
      peer.makingOffer || peer.pc.signalingState !== "stable";
    if (collision && !peer.polite) {
      peer.ignoreOffer = true;
      return;
    }
    if (collision)
      await peer.pc.setLocalDescription({ type: "rollback" });
    peer.ignoreOffer = false;
    await peer.pc.setRemoteDescription(offer);
    await adoptFacecamTransceiver(peer);
    const answer = await peer.pc.createAnswer();
    await peer.pc.setLocalDescription(peer.adaptive?.withOpus(answer) ?? answer);
    send(id, "answer", peer.pc.localDescription);
    if (peer.pendingRenegotiation) {
      peer.pendingRenegotiation = false;
      await renegotiate(id, peer);
    }
  }
  type ResumePeer = { counts: RecoveryCounts; name: string; live: boolean;
    videoOn: boolean; speaking: boolean; facecamMline: boolean };
  async function connect(id: string, offer?: RTCSessionDescriptionInit,
    peerRole: CallRole = "participant", resume?: ResumePeer) {
    if (closed || peers.has(id)) return;
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }],
    });
    const peerTile = tile(false, resume?.name ?? "Participante");
    const view = peerTile.video;
    const remote = new MediaStream();
    view.srcObject = remote;
    pc.ontrack = (e) => {
      const peer = peers.get(id);
      const isFacecam =
        e.track.kind === "video" &&
        Boolean(peer?.facecamTransceiver) &&
        e.transceiver !== peer?.mainTransceiver;
      if (isFacecam && peer) {
        // Segundo fluxo: vai para o PiP, nunca para o tile principal.
        peer.facecamTrack = e.track;
        e.track.addEventListener("unmute", () => updateRemoteFacecam(peer));
        e.track.addEventListener("mute", () => updateRemoteFacecam(peer));
        e.track.addEventListener("ended", () => {
          if (peer.facecamTrack === e.track) peer.facecamTrack = null;
          updateRemoteFacecam(peer);
        });
        updateRemoteFacecam(peer);
        return;
      }
      remote.addTrack(e.track);
      if (e.track.kind === "video") {
        if (peer) peer.mainTrack = e.track;
        e.track.addEventListener("unmute", () => {
          if (view.videoWidth > 0)
            peerTile.setPlaceholder(
              false,
              peers.get(id)?.live ? "Tela compartilhada" : "Câmera desligada",
            );
        });
        e.track.addEventListener("mute", () => {
          const current = peers.get(id);
          peerTile.setPlaceholder(
            !(current?.live && current.videoOn && current.facecamTrack),
            current?.live ? "Tela compartilhada" : "Câmera desligada",
          );
          if (current) updateRemoteFacecam(current);
        });
        void view.play().catch(() => {
          view.controls = true;
        });
      }
    };
    const onPeerState = () => {
      const peer = peers.get(id);
      if (pc.connectionState === "connected") peer?.adaptive?.start();
      peer?.recovery?.handleStateChange();
      report();
    };
    pc.onconnectionstatechange = onPeerState;
    pc.oniceconnectionstatechange = onPeerState;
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
    function transceiverFor(kind: Device) {
      const transceiver =
        pc.getTransceivers().find((t) => t.receiver.track.kind === kind) ??
        pc.addTransceiver(kind);
      // Audiência é somente-recepção de verdade: nem transceiver de envio.
      transceiver.direction = audience ? "recvonly" : "sendrecv";
      return transceiver;
    }
    const audioTransceiver = transceiverFor("audio");
    const mainTransceiver = transceiverFor("video");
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
        updateRemoteFacecam(p);
        p.speaking = state.speaking === true;
        report();
      } catch {}
    };
    const peer: Peer = {
      pc,
      view,
      tile: peerTile,
      audio: audioTransceiver.sender,
      video: mainTransceiver.sender,
      mainTransceiver,
      data,
      name: resume?.name ?? "Participante",
      role: peerRole,
      live: resume?.live ?? false,
      videoOn: resume?.videoOn ?? false,
      speaking: resume?.speaking ?? false,
      reconnectStatus: resume ? "reconectando" : undefined,
      connectionReason: resume ? "Reconectando à sala mantendo a live aberta." : undefined,
      polite: Boolean(offer),
      makingOffer: false,
      ignoreOffer: false,
      pendingRenegotiation: false,
      initialSent: false,
    };
    peers.set(id, peer);
    peer.adaptive = createAdaptivePeer({
      pc, getContext: () => adaptiveContext(peer),
      getSenders: () => ({ audio: peer.audio, main: peer.video, facecam: peer.facecam }),
      onStatus: (status) => {
        peer.connectionLevel = status.level;
        if (peer.reconnectStatus !== "reconectando" && peer.reconnectStatus !== "sem-rede")
          peer.connectionReason = status.reason;
        report();
      },
    });
    peer.connectionLevel = peer.adaptive.status().level;
    peer.connectionReason ??= peer.adaptive.status().reason;
    peer.recovery = createRecoveryController({
      isOfferer: () => !peer.polite,
      getState: () => ({ connectionState: pc.connectionState,
        iceConnectionState: pc.iceConnectionState,
        online: typeof navigator === "undefined" || navigator.onLine !== false }),
      initial: resume?.counts,
      onIceRestart: () => void renegotiate(id, peer, true),
      onRejoin: (counts) => {
        // Reentrar recriando o peer: papel, nome, live e tracks locais
        // (globais) preservados; a oferta nova é renegociação/ICE novo.
        const snapshot: ResumePeer = { counts, name: peer.name, live: peer.live,
          videoOn: peer.videoOn, speaking: peer.speaking,
          facecamMline: Boolean(peer.facecamTransceiver) };
        drop(id);
        if (!closed) void connect(id, undefined, peer.role, snapshot)
          .catch(() => report("Falha ao reconectar participante."));
      },
      onGiveUp: (reason) => { drop(id); report(reason); },
      onStatus: (status, reason) => {
        peer.reconnectStatus = status;
        peer.connectionReason = status !== "conectado" ? reason : peer.adaptive?.status().reason;
        report();
      },
    });
    report();
    // Facecam já ligada ao conectar: quem oferta inclui o segundo fluxo na
    // oferta inicial; quem responde adota o da oferta ou, se a oferta não
    // tinha, renegocia logo após responder (nunca m-line extra na resposta).
    await adoptFacecamTransceiver(peer);
    if (!offer && !audience && !peer.facecam) {
      const { facecam } = selectVideoTracks(tracks.screen, tracks.video);
      if (facecam || resume?.facecamMline) {
        const transceiver = pc.addTransceiver("video");
        transceiver.direction = "sendrecv";
        peer.facecamTransceiver = transceiver;
        peer.facecam = transceiver.sender;
        await peer.facecam.replaceTrack(facecam).catch(() => {});
        await peer.adaptive?.refresh();
      }
    }
    if (!audience) {
      await peer.audio.replaceTrack(sound());
      await peer.video.replaceTrack(
        selectVideoTracks(tracks.screen, tracks.video).main,
      );
    }
    await constrainSenders(streamSettings);
    const description = offer ? await pc.createAnswer() : await pc.createOffer();
    await pc.setLocalDescription(peer.adaptive.withOpus(description));
    send(id, offer ? "answer" : "offer", pc.localDescription);
    sent = true;
    peer.initialSent = true;
    if (pc.connectionState === "connected") peer.adaptive.start();
    for (const c of pending) send(id, "candidate", c);
    if (!peer.facecam) await ensureFacecamSender(id, peer);
    else if (peer.pendingRenegotiation) {
      peer.pendingRenegotiation = false;
      await renegotiate(id, peer);
    }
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
          } else if (type === "offer") {
            const existing = peers.get(from);
            if (existing)
              await handleRenegotiationOffer(from, existing, value);
            else await connect(from, value);
          } else if (type === "answer") {
            const peer = peers.get(from);
            if (peer && peer.pc.signalingState === "have-local-offer") {
              await peer.pc.setRemoteDescription(value);
              peer.ignoreOffer = false;
              if (peer.pendingRenegotiation) {
                peer.pendingRenegotiation = false;
                await renegotiate(from, peer);
              }
            }
          } else if (type === "candidate") {
            const peer = peers.get(from);
            try {
              await peer?.pc.addIceCandidate(value);
            } catch {
              // Candidato de uma oferta ignorada na colisão (impolite).
              if (!peer?.ignoreOffer) throw new Error("candidate");
            }
          }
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