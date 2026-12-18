import { client } from "./container";

// Presença da live do canal, sem Cloudflare Stream (decisão de custo do
// usuário): a mídia viaja pela própria chamada (RealtimeKit quando
// configurado, senão WebRTC direto) e esta tabela só anuncia quem está ao
// vivo, desde quando, com heartbeat. Nenhuma chamada à Edge Function
// stream-live nem aos secrets CF_ACCOUNT_ID/CLOUDFLARE_API_TOKEN aqui.
export type LiveBroadcast = {
  room: string;
  host: string;
  host_name: string | null;
  started_at: string;
  heartbeat_at: string;
};

export const liveAvailable = Boolean(client);
export const LIVE_BROADCAST_STALE_MS = 45_000;

export class LivePresenceError extends Error {}

export async function currentLiveUserId(): Promise<string | null> {
  if (!client) return null;
  const { data, error } = await client.auth.getUser();
  return error ? null : (data.user?.id ?? null);
}

function isFresh(row: LiveBroadcast | null): row is LiveBroadcast {
  if (!row) return false;
  const age = Date.now() - Date.parse(row.heartbeat_at);
  return Number.isFinite(age) && age < LIVE_BROADCAST_STALE_MS;
}

export async function findLiveBroadcast(
  room: string,
): Promise<LiveBroadcast | null> {
  if (!client) return null;
  const { data, error } = await client
    .from("live_broadcasts")
    .select("room,host,host_name,started_at,heartbeat_at")
    .eq("room", room)
    .maybeSingle();
  if (error) throw new LivePresenceError("Não foi possível verificar a live.");
  const row = data as LiveBroadcast | null;
  return isFresh(row) ? row : null;
}

/**
 * Anuncia a live na tabela de presença. Se outra pessoa já está ao vivo e o
 * heartbeat dela está fresco, recusa com mensagem amigável. Registro velho
 * (anfitrião caiu sem encerrar) é substituído.
 */
export async function startLivePresence(
  room: string,
  hostName: string,
): Promise<LiveBroadcast> {
  if (!client) throw new LivePresenceError("Live requer uma sessão conectada.");
  const me = await currentLiveUserId();
  if (!me) throw new LivePresenceError("Live requer uma sessão conectada.");
  const existing = await findLiveBroadcast(room).catch(() => null);
  if (existing && existing.host !== me)
    throw new LivePresenceError(
      `${existing.host_name ?? "Outra pessoa"} já está ao vivo neste canal.`,
    );
  if (existing?.host === me) {
    await heartbeatLivePresence(room);
    return existing;
  }
  // Limpa registro expirado de outra pessoa (a RLS permite após 45s).
  await client.from("live_broadcasts").delete().eq("room", room);
  const now = new Date().toISOString();
  const { data, error } = await client
    .from("live_broadcasts")
    .insert({ room, host: me, host_name: hostName.slice(0, 60), started_at: now, heartbeat_at: now })
    .select("room,host,host_name,started_at,heartbeat_at")
    .single();
  if (error)
    throw new LivePresenceError(
      "Não foi possível anunciar a live. Confira a conexão e tente de novo.",
    );
  return data as LiveBroadcast;
}

export async function heartbeatLivePresence(room: string): Promise<void> {
  if (!client) throw new LivePresenceError("Live requer uma sessão conectada.");
  const me = await currentLiveUserId();
  const { data, error } = await client
    .from("live_broadcasts")
    .update({ heartbeat_at: new Date().toISOString() })
    .eq("room", room)
    .eq("host", me ?? "")
    .select("room");
  if (error || !data?.length)
    throw new LivePresenceError("Conexão com o anúncio da live perdida.");
}

export async function stopLivePresence(room: string): Promise<void> {
  if (!client) return;
  const me = await currentLiveUserId();
  if (!me) return;
  const { error } = await client
    .from("live_broadcasts")
    .delete()
    .eq("room", room)
    .eq("host", me);
  if (error)
    throw new LivePresenceError("Não foi possível encerrar o anúncio da live.");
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
