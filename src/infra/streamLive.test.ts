import { afterEach, expect, it, vi } from "vitest";
import { handle } from "../../supabase/functions/stream-live/index.js";
import {
  closeWebRtcSession,
  publishLiveBroadcast,
  watchLiveBroadcastVideo,
} from "./streamLive";

afterEach(() => vi.unstubAllGlobals());

const room = crypto.randomUUID();
const user = crypto.randomUUID();
const config: Record<string, string> = {
  SUPABASE_URL: "https://supabase.example",
  SUPABASE_ANON_KEY: "public",
  CF_ACCOUNT_ID: "account",
  CLOUDFLARE_API_TOKEN: "private",
};
const env = (name: string) => config[name];
const request = (body: object) =>
  new Request("https://supabase.example/functions/v1/stream-live", {
    method: "POST",
    headers: { authorization: "Bearer user-session" },
    body: JSON.stringify(body),
  });

it("responde ao preflight CORS sem autenticação nem chamadas externas", async () => {
  const send = vi.fn();
  const preflight = new Request(
    "https://supabase.example/functions/v1/stream-live",
    {
      method: "OPTIONS",
      headers: {
        Origin: "https://aura67-alpha.vercel.app",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers":
          "authorization, apikey, x-client-info, content-type",
      },
    },
  );

  const response = await handle(preflight, env, send);
  expect(response.status).toBe(200);
  expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
  expect(response.headers.get("Access-Control-Allow-Methods")).toContain(
    "POST",
  );
  expect(response.headers.get("Access-Control-Allow-Headers")).toContain(
    "authorization",
  );
  expect(send).not.toHaveBeenCalled();
});

it("só devolve a credencial WHIP ao publicador e persiste o endereço WHEP", async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: user }))
    .mockResolvedValueOnce(Response.json([{ id: room }]))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(
      Response.json({
        success: true,
        result: {
          uid: "a".repeat(32),
          webRTC: { url: "https://customer.example/secret/webRTC/publish" },
          webRTCPlayback: {
            url: "https://customer.example/input/webRTC/play",
          },
          rtmps: { streamKey: "must-not-leak" },
        },
      }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 201 }));

  const response = await handle(request({ room }), env, send);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    uid: "a".repeat(32),
    publishUrl: "https://customer.example/secret/webRTC/publish",
  });
  const stored = JSON.parse(send.mock.calls[4][1].body);
  expect(stored).toMatchObject({
    room,
    host: user,
    input_uid: "a".repeat(32),
    playback_url: "https://customer.example/input/webRTC/play",
  });
  expect(JSON.stringify(stored)).not.toContain("must-not-leak");
});

it("não cria uma transmissão para quem não acessa o canal", async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: user }))
    .mockResolvedValueOnce(Response.json([]));

  const response = await handle(request({ room }), env, send);
  expect(response.status).toBe(403);
  expect(send).toHaveBeenCalledTimes(2);
});

it("encerra a entrada Cloudflare e remove o anúncio do canal", async () => {
  const input = "b".repeat(32);
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: user }))
    .mockResolvedValueOnce(
      Response.json([{ host: user, input_uid: input }]),
    )
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));

  const response = await handle(
    request({ action: "stop", room }),
    env,
    send,
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ stopped: true });
  expect(send.mock.calls[2][0]).toContain("/stream/live_inputs/" + input);
  expect(send.mock.calls[2][1].method).toBe("DELETE");
  expect(send.mock.calls[3][1].method).toBe("DELETE");
});

it("negocia publicação WHIP e reprodução WHEP com ofertas SDP", async () => {
  const peer = {
    createOffer: vi.fn().mockResolvedValue({ type: "offer", sdp: "offer-sdp" }),
    setLocalDescription: vi.fn(),
    setRemoteDescription: vi.fn(),
    addTransceiver: vi.fn(),
    close: vi.fn(),
    ontrack: null as ((event: RTCTrackEvent) => void) | null,
  } as unknown as RTCPeerConnection;
  vi.stubGlobal("RTCPeerConnection", vi.fn(() => peer));
  const fetch = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
    async () =>
      new Response("answer-sdp", {
        status: 201,
        headers: { Location: "/session/1" },
      }),
  );
  vi.stubGlobal("fetch", fetch);

  const track = { kind: "video" } as MediaStreamTrack;
  const media = { getTracks: () => [track] } as unknown as MediaStream;
  const published = await publishLiveBroadcast(
    "https://customer.example/secret/webRTC/publish",
    media,
  );
  expect(peer.addTransceiver).toHaveBeenCalledWith(track, {
    direction: "sendonly",
  });
  expect(fetch.mock.calls[0]?.[1]).toMatchObject({
    method: "POST",
    headers: { "Content-Type": "application/sdp" },
    body: "offer-sdp",
  });
  await closeWebRtcSession(published);
  expect(fetch.mock.calls[1]?.[1]).toMatchObject({ method: "DELETE" });

  const incomingTrack = { kind: "video" } as MediaStreamTrack;
  const stream = { addTrack: vi.fn() } as unknown as MediaStream;
  vi.stubGlobal("MediaStream", vi.fn(() => stream));
  const video = {
    srcObject: null,
    play: vi.fn().mockResolvedValue(undefined),
  } as unknown as HTMLVideoElement;
  const watching = await watchLiveBroadcastVideo(
    "https://customer.example/input/webRTC/play",
    video,
  );
  expect(peer.addTransceiver).toHaveBeenNthCalledWith(2, "video", {
    direction: "recvonly",
  });
  expect(peer.addTransceiver).toHaveBeenNthCalledWith(3, "audio", {
    direction: "recvonly",
  });
  peer.ontrack?.({ track: incomingTrack } as RTCTrackEvent);
  expect(stream.addTrack).toHaveBeenCalledWith(incomingTrack);
  await closeWebRtcSession(watching);
});

