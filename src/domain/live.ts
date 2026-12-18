// Live sem Cloudflare Stream: a transmissão usa a própria chamada do canal.
// Quem assiste entra somente-recepção (não publica áudio/vídeo), então não
// ocupa vaga de participante. No caminho direto (mesh) cada espectador é uma
// conexão a mais no upload do anfitrião: a qualidade cai em degraus conforme
// a audiência cresce, até o teto da sala. No caminho RealtimeKit (SFU) o
// servidor redistribui o fluxo e a audiência escala muito além disso.
export type CallRole = "participant" | "host" | "audience";

/** Vagas de quem publica mídia (anfitrião + convidados) no mesh. */
export const MESH_PUBLISHER_LIMIT = 4;
/** Espectadores somente-recepção no mesh, além dos publicadores. */
export const MESH_AUDIENCE_LIMIT = 12;

export type AudienceQuality = {
  /** Teto de bitrate de vídeo por espectador, em bps. */
  maxBitrate: number;
  maxFramerate: number;
  /** Redução de resolução aplicada ao envio (1 = original). */
  scaleResolutionDownBy: number;
  label: string;
};

/**
 * Qualidade adaptativa do anfitrião no mesh. O upload total fica em torno de
 * audiência × maxBitrate: com 12 espectadores a ~600 kbps são ~7 Mbps, que
 * uma banda larga comum sustenta; acima disso a sala enche em vez de travar.
 */
export function audienceQuality(viewers: number): AudienceQuality {
  if (viewers <= 2)
    return { maxBitrate: 2_500_000, maxFramerate: 30, scaleResolutionDownBy: 1, label: "720p" };
  if (viewers <= 4)
    return { maxBitrate: 1_200_000, maxFramerate: 30, scaleResolutionDownBy: 1, label: "720p econômica" };
  if (viewers <= 8)
    return { maxBitrate: 800_000, maxFramerate: 24, scaleResolutionDownBy: 1.5, label: "480p" };
  return { maxBitrate: 600_000, maxFramerate: 20, scaleResolutionDownBy: 2, label: "360p" };
}

export function meshRoomFull(publishers: number, audience: number): boolean {
  return publishers > MESH_PUBLISHER_LIMIT || audience > MESH_AUDIENCE_LIMIT;
}

export const LIVE_ROOM_FULL_MESSAGE =
  "A sala da live encheu por enquanto. Tente de novo em alguns minutos — quando alguém sair, a vaga abre.";

export function formatLiveDuration(startedAt: string, now = Date.now()): string {
  const seconds = Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000));
  if (!Number.isFinite(seconds)) return "";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
