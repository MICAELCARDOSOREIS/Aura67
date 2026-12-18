import { client } from "./container";

export type LiveBroadcast = {
  room: string;
  host: string;
  input_uid: string;
  playback_url: string;
  heartbeat_at: string;
};

export type LiveBroadcastCredentials = {
  uid: string;
  publishUrl: string;
};

export type WebRtcSession = {
  peer: RTCPeerConnection;
  sessionUrl?: string;
};

export const streamLiveAvailable = Boolean(client);
export const LIVE_BROADCAST_STALE_MS = 45_000;

export async function currentLiveUserId(): Promise<string | null> {
  if (!client) return null;
  const { data, error } = await client.auth.getUser();
  return error ? null : (data.user?.id ?? null);
}

export async function createLiveBroadcast(
  room: string,
): Promise<LiveBroadcastCredentials> {
  if (!client) throw new Error("Transmissão requer uma sessão conectada.");
  const { data, error } = await client.functions.invoke("stream-live", {
    body: { action: "start", room },
  });
  if (error || !data?.uid || !data?.publishUrl) {
    throw new Error("Não foi possível preparar a transmissão.");
  }
  return { uid: data.uid as string, publishUrl: data.publishUrl as string };
}

export async function stopLiveBroadcast(room: string): Promise<void> {
  if (!client) return;
  const { error } = await client.functions.invoke("stream-live", {
    body: { action: "stop", room },
  });
  if (error) throw new Error("Não foi possível encerrar a transmissão.");
}

export async function heartbeatLiveBroadcast(room: string): Promise<void> {
  if (!client) throw new Error("Transmissão requer uma sessão conectada.");
  const { error } = await client.functions.invoke("stream-live", {
    body: { action: "heartbeat", room },
  });
  if (error) throw new Error("Conexão com a transmissão perdida.");
}

export async function findLiveBroadcast(
  room: string,
): Promise<LiveBroadcast | null> {
  if (!client) return null;
  const { data, error } = await client
    .from("live_broadcasts")
    .select("room,host,input_uid,playback_url,heartbeat_at")
    .eq("room", room)
    .maybeSingle();
  if (error) throw error;
  return data as LiveBroadcast | null;
}

export function watchLiveBroadcast(room: string, refresh: () => void) {
  const api = client;
  if (!api) return () => {};
  const channel = api
    .channel("live-broadcast-" + room)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "live_broadcasts",
        filter: "room=eq." + room,
      },
      refresh,
    )
    .subscribe((state) => {
      if (state === "SUBSCRIBED") refresh();
    });
  return () => {
    void api.removeChannel(channel);
  };
}

async function negotiate(
  peer: RTCPeerConnection,
  endpoint: string,
): Promise<WebRtcSession> {
  const offer = await peer.createOffer();
  await peer.setLocalDescription(offer);
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/sdp" },
    body: offer.sdp,
  });
  if (!response.ok) throw new Error("Não foi possível conectar à transmissão.");
  const answer = await response.text();
  await peer.setRemoteDescription({ type: "answer", sdp: answer });
  const location = response.headers.get("Location");
  return {
    peer,
    sessionUrl: location ? new URL(location, endpoint).toString() : undefined,
  };
}

export async function publishLiveBroadcast(
  endpoint: string,
  media: MediaStream,
): Promise<WebRtcSession> {
  const peer = new RTCPeerConnection();
  for (const track of media.getTracks()) {
    peer.addTransceiver(track, { direction: "sendonly" });
  }
  try {
    return await negotiate(peer, endpoint);
  } catch (error) {
    peer.close();
    throw error;
  }
}

export async function watchLiveBroadcastVideo(
  endpoint: string,
  video: HTMLVideoElement,
): Promise<WebRtcSession> {
  const peer = new RTCPeerConnection();
  const media = new MediaStream();
  peer.addTransceiver("video", { direction: "recvonly" });
  peer.addTransceiver("audio", { direction: "recvonly" });
  peer.ontrack = ({ track }) => media.addTrack(track);
  video.srcObject = media;
  try {
    const session = await negotiate(peer, endpoint);
    await video.play().catch(() => {});
    return session;
  } catch (error) {
    peer.close();
    video.srcObject = null;
    throw error;
  }
}

export async function closeWebRtcSession(
  session: WebRtcSession | null | undefined,
): Promise<void> {
  if (!session) return;
  if (session.sessionUrl) {
    await fetch(session.sessionUrl, { method: "DELETE" }).catch(() => {});
  }
  session.peer.close();
}
