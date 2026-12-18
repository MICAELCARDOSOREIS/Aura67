import type { ShareMode } from "../domain/call";
import type { CallRole } from "../domain/live";
import {
  directCall,
  constrainStreamTrack,
  idleMedia,
  type Device,
  type MediaState,
  type StreamSettings,
} from "./directCall";
import { client } from "./container";
import type {} from "@cloudflare/realtimekit-ui";
type SDK = typeof import("@cloudflare/realtimekit").default;
export type CallSession = {
  ui: HTMLElement;
  toggle: (device: Device, enabled: boolean) => Promise<void>;
  direct: boolean;
  role: CallRole;
  setStreamSettings: (settings: StreamSettings) => Promise<void>;
  startScreenShare: (mode: ShareMode) => Promise<void>;
  stopScreenShare: () => Promise<void>;
};
let ready: Promise<SDK> | undefined;
async function load() {
  const [sdk, ui] = await Promise.all([
    import(/* webpackIgnore: true */ "/rtk/client/dist/index.es.js" as string),
    import(
      /* webpackIgnore: true */ "/rtk/ui/loader/index.es2017.js" as string
    ),
  ]);
  await ui.defineCustomElements();
  return sdk.default;
}
export async function join(
  room: string,
  signal: AbortSignal,
  update: (state: MediaState) => void,
 nickname?:string,
 role: CallRole = "participant",
): Promise<CallSession> {
  if (!client) throw Error();
  const { data, error } = await client.functions.invoke("call", {
    body: { room, role },
    signal,
  });
  if (error || !data?.token) throw Error();
  signal.throwIfAborted();
  if (data.gateway) return directCall(data.gateway, data.token, signal, update, nickname, role);
  const sdk = await (ready ??= load().catch((e) => {
    ready = undefined;
    throw e;
  }));
  signal.throwIfAborted();
  const meeting = await sdk.init({
    authToken: data.token,
    defaults: {
      audio: false,
      video: false,
      mediaConfiguration: {
        audio: { echoCancellation: true, noiseSupression: true, autoGainControl: true },
      },
    },
  });
  const ui = document.createElement("rtk-meeting");
  const canProduceVideo =
    meeting.self.permissions.canProduceVideo === "ALLOWED";
  // RealtimeKit publica câmera e tela como tracks independentes (permissões
  // separadas canProduceVideo/canProduceScreenshare): ligar uma não desliga
  // a outra, então a facecam funciona se o preset liberar as duas. A UI do
  // SDK mostra tela e câmera em tiles próprios — o PiP sobreposto é do modo
  // direto. Se o preset negar uma das permissões, só aquela fica bloqueada.
  const canProduceScreenshare =
    meeting.self.permissions.canProduceScreenshare === "ALLOWED";
  let audioEnabled = meeting.self.audioEnabled;
  let videoEnabled = meeting.self.videoEnabled;
  let screenShareEnabled = meeting.self.screenShareEnabled;
  let cameraError = canProduceVideo
    ? undefined
    : "Este canal não permite publicar vídeo. O preset da chamada precisa liberar a câmera.";
  let streamSettings: StreamSettings = { quality: "720p", fps: 30 };
  const reportMedia = (patch: Partial<MediaState> = {}) => {
    if (signal.aborted) return;
    const peers = [...meeting.participants.joined.values()];
    update({
      ...idleMedia,
      audio: audioEnabled,
      video: videoEnabled,
      screen: screenShareEnabled,
      facecam: videoEnabled && screenShareEnabled,
      peers: peers.length,
      role,
      quality: streamSettings.quality,
      fps: streamSettings.fps,
      videoPeers: peers.filter((participant) => participant.videoEnabled || participant.screenShareEnabled).length,
      participants: peers.map((participant) => ({
        id: participant.id,
        name: participant.name,
        live: participant.screenShareEnabled,
        video: participant.videoEnabled,
        audio: participant.audioEnabled,
        speaking: false,
        volume: () => {},
      })),
      ...patch,
      error: patch.error ?? cameraError,
    });
  };
  const onParticipantChange = () => reportMedia();
  const onAudio = ({ audioEnabled: enabled }: { audioEnabled: boolean }) => {
    audioEnabled = enabled;
    reportMedia();
  };
  const onVideo = ({ videoEnabled: enabled }: { videoEnabled: boolean }) => {
    videoEnabled = enabled;
    reportMedia();
  };
  const stopScreenShare = async () => {
    if (!meeting.self?.disableScreenShare)
      throw Error("Controle de captura indisponível");
    await meeting.self.disableScreenShare();
    // Parar a tela não desliga a câmera (facecam volta a ser só câmera).
    screenShareEnabled = false;
    reportMedia();
  };
  const onShare = ({
    screenShareEnabled: enabled,
  }: {
    screenShareEnabled: boolean;
  }) => {
    screenShareEnabled = enabled;
    reportMedia();
  };
  const onPermission = ({
    kind,
    message,
  }: {
    kind: "audio" | "video" | "screenshare";
    message: string;
  }) => {
    if (kind !== "video") return;
    cameraError =
      message === "DENIED"
        ? "Permita o acesso à câmera nas configurações do navegador."
        : message === "SYSTEM_DENIED"
          ? "O sistema operacional bloqueou o acesso à câmera."
          : message === "COULD_NOT_START"
            ? "A câmera não iniciou. Verifique se outro aplicativo está usando o dispositivo."
            : message === "NO_DEVICES_AVAILABLE"
              ? "Nenhuma câmera foi encontrada neste dispositivo."
              : !canProduceVideo
                ? "Este canal não permite publicar vídeo. O preset da chamada precisa liberar a câmera."
                : undefined;
    reportMedia();
  };
  meeting.self.on("audioUpdate", onAudio);
  meeting.self.on("videoUpdate", onVideo);
  meeting.self.on("screenShareUpdate", onShare);
  meeting.self.on("mediaPermissionUpdate", onPermission);
  meeting.participants.on("participantJoined", onParticipantChange);
  meeting.participants.on("participantLeft", onParticipantChange);
  meeting.participants.on("participantsCleared", onParticipantChange);
  meeting.participants.on("participantsUpdate", onParticipantChange);
  reportMedia();
  const close = () => {
    meeting.self.off("audioUpdate", onAudio);
    meeting.self.off("videoUpdate", onVideo);
    meeting.self.off("screenShareUpdate", onShare);
    meeting.self.off("mediaPermissionUpdate", onPermission);
    meeting.participants.off("participantJoined", onParticipantChange);
    meeting.participants.off("participantLeft", onParticipantChange);
    meeting.participants.off("participantsCleared", onParticipantChange);
    meeting.participants.off("participantsUpdate", onParticipantChange);
    ui.remove();
    void stopScreenShare()
      .catch(() => {})
      .finally(() => {
        void meeting.leaveRoom().catch(() => {});
      });
  };
  if (signal.aborted) {
    close();
    signal.throwIfAborted();
  }
  signal.addEventListener("abort", close, { once: true });
  ui.meeting = meeting;
  return {
    ui,
    direct: false,
    role,
    toggle: async (device, enabled) => {
      if (role === "audience" && enabled)
        throw Error("Na audiência você só assiste: câmera e microfone ficam desligados.");
      if (device === "audio") {
        if (enabled) await meeting.self.enableAudio();
        else meeting.self.disableAudio();
        audioEnabled = enabled;
      } else if (enabled) {
        // Câmera durante o compartilhamento = facecam; não para a tela.
        await meeting.self.enableVideo();
        videoEnabled = true;
      } else {
        meeting.self.disableVideo();
        videoEnabled = false;
      }
      reportMedia();
    },
    startScreenShare: async (mode) => {
      if (role === "audience")
        throw Error("Na audiência você só assiste: compartilhamento fica desligado.");
      signal.throwIfAborted();
      if (
        !meeting.self?.enableScreenShare ||
        !meeting.self.disableScreenShare
      ) {
        throw Error("Compartilhamento de tela indisponível neste preset.");
      }
      // Compartilhar a tela não desliga a câmera: com as duas ligadas, a
      // câmera continua como facecam.
      try {
        await meeting.self.enableScreenShare();
      } catch (error) {
        if (!canProduceScreenshare)
          throw Error(
            "Este canal não permite compartilhar tela. O preset da chamada precisa liberar a tela.",
          );
        throw error;
      }
      screenShareEnabled = true;
      const track = meeting.self.screenShareTracks?.video;
      if (track && mode === "game") track.contentHint = "motion";
      reportMedia();
      if (signal.aborted) {
        await stopScreenShare();
        signal.throwIfAborted();
      }
    },
    setStreamSettings: async (settings) => {
      const track = meeting.self?.screenShareTracks?.video;
      if (!track) throw Error("Faixa de transmissão indisponível");
      await constrainStreamTrack(track, settings);
      streamSettings = settings;
      reportMedia();
    },
    stopScreenShare,
  };
}
