import { client } from "./container";
type Meeting = { leaveRoom: () => Promise<void> };
type UI = HTMLElement & { meeting?: Meeting };
let ready: Promise<{ init: (options: object) => Promise<Meeting> }> | undefined;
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
export async function join(room: string, signal: AbortSignal) {
  if (!client) throw Error();
  const sdk = await (ready ??= load().catch((e) => {
    ready = undefined;
    throw e;
  }));
  signal.throwIfAborted();
  const { data, error } = await client.functions.invoke("call", {
    body: { room },
    signal,
  });
  if (error || !data?.token) throw Error();
  signal.throwIfAborted();
  const meeting = await sdk.init({
    authToken: data.token,
    defaults: { audio: false, video: false },
  });
  const ui = document.createElement("rtk-meeting") as UI;
  const close = () => {
    ui.remove();
    void meeting.leaveRoom().catch(() => {});
  };
  if (signal.aborted) {
    close();
    signal.throwIfAborted();
  }
  signal.addEventListener("abort", close, { once: true });
  ui.meeting = meeting;
  return ui;
}
