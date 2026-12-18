import type { ShareMode } from "../domain/call";
import { directCall, type Device, type MediaState } from "./directCall";
import { client, isLocalGuest } from "./container";
import type {} from "@cloudflare/realtimekit-ui";
type SDK = typeof import("@cloudflare/realtimekit").default;
export type CallSession = {
  ui: HTMLElement;
  toggle?: (device: Device, enabled: boolean) => Promise<void>;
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
): Promise<CallSession> {
  if (!client || isLocalGuest()) throw Error();
  const { data, error } = await client.functions.invoke("call", {
    body: { room },
    signal,
  });
  if (error || !data?.token) throw Error();
  signal.throwIfAborted();
  if (data.gateway) return directCall(data.gateway, data.token, signal, update);
  const sdk = await (ready ??= load().catch((e) => {
    ready = undefined;
    throw e;
  }));
  signal.throwIfAborted();
  const meeting = await sdk.init({
    authToken: data.token,
    defaults: { audio: false, video: false },
  });
  const ui = document.createElement("rtk-meeting");
  const stopScreenShare = async () => {
    if (!meeting.self?.disableScreenShare)
      throw Error("Controle de captura indisponível");
    await meeting.self.disableScreenShare();
  };
  const onShare = ({ screenShareEnabled }: { screenShareEnabled: boolean }) => {
    if (!signal.aborted && !screenShareEnabled)
      update({ audio: false, video: false, screen: false, peers: 0 });
  };
  meeting.self.on("screenShareUpdate", onShare);
  const close = () => {
    meeting.self.off("screenShareUpdate", onShare);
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
    startScreenShare: async (mode) => {
      signal.throwIfAborted();
      if (
        !meeting.self?.enableScreenShare ||
        !meeting.self.disableScreenShare
      ) {
        throw Error("Compartilhamento de tela indisponível neste preset.");
      }
      await meeting.self.enableScreenShare();
      const track = meeting.self.screenShareTracks?.video;
      if (track && mode === "game") track.contentHint = "motion";
      if (signal.aborted) {
        await stopScreenShare();
        signal.throwIfAborted();
      }
    },
    stopScreenShare,
  };
}
