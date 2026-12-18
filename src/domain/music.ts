import { z } from "zod";
export type Queue = {
  videos: string[];
  started: string | null;
  revision: number;
};
export const empty: Queue = { videos: [], started: null, revision: 0 };
export function videoId(raw: string) {
  const url = new URL(raw.trim());
  if (url.protocol !== "https:") throw Error("HTTPS obrigatório");
  const host = url.hostname.replace(/^(www|music|m)\./, "");
  const [, prefix, value] = url.pathname.split("/");
  const id =
    host === "youtu.be"
      ? prefix
      : host === "youtube.com"
        ? prefix === "watch"
          ? url.searchParams.get("v")
          : ["shorts", "embed", "live"].includes(prefix)
            ? value
            : null
        : null;
  return z
    .string()
    .regex(/^[\w-]{11}$/)
    .parse(id);
}
export function updateQueue(
  q: Queue,
  action: string | number,
  now: string,
): Queue {
  if (typeof action === "number") {
    if (q.revision !== action || !q.videos.length) return q;
    return {
      videos: q.videos.slice(1),
      started: q.videos.length > 1 ? now : null,
      revision: q.revision + 1,
    };
  }
  if (q.videos.length >= 50) throw Error("Fila cheia");
  return { ...q, videos: [...q.videos, action], started: q.started ?? now };
}
export function idsFromBody(body: string): string[] {
  const ids: string[] = [];
  const candidates = body.match(/https:\/\/[^\s"'<>]+/g) ?? [];
  for (const raw of candidates) {
    try {
      ids.push(videoId(raw.replace(/[),.;:!?]+$/, "")));
    } catch {
      // Endereço que não é vídeo do YouTube, como Discord trata links comuns.
    }
  }
  return [...new Set(ids)];
}
export function formatDuration(iso: string): string {
  const parsed = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso ?? "");
  if (!parsed) return "";
  const h = Number(parsed[1] ?? 0),
    m = Number(parsed[2] ?? 0),
    s = Number(parsed[3] ?? 0);
  const tail = `${m}:${String(s).padStart(2, "0")}`;
  return h
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : tail;
}
