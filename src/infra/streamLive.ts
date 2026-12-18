import { client } from "./container";

export type LiveBroadcast = { uid: string; rtmps: { url: string; streamKey: string }; playback: string };

/** Solicita ao servidor uma entrada de transmissão autorizada para o canal. */
export async function createLiveBroadcast(room: string): Promise<LiveBroadcast> {
  if (!client) throw new Error("Transmissão requer uma sessão conectada.");
  const { data, error } = await client.functions.invoke("stream-live", { body: { room } });
  if (error || !data?.uid || !data?.rtmps?.url || !data?.rtmps?.streamKey || !data?.playback) {
    throw new Error("Não foi possível preparar a transmissão.");
  }
  return data as LiveBroadcast;
}
