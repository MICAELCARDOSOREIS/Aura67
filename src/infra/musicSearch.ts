import { z } from "zod";
import { client } from "./container";

export const searchResultSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{11}$/),
  title: z.string(),
  channel: z.string(),
  thumbnail: z.string(),
});

export type MusicSearchResult = z.infer<typeof searchResultSchema>;

export const trackSchema = searchResultSchema.extend({
  duration: z.string().catch(""),
});

export type MusicTrack = z.infer<typeof trackSchema>;

export async function searchYouTube(
  query: string,
): Promise<MusicSearchResult[]> {
  const q = z.string().trim().min(1).max(80).parse(query);
  if (!client) throw Error("Pesquisa requer conta online");
  const { data, error } = await client.functions.invoke("youtube-search", {
    body: { q },
  });
  if (error || !Array.isArray(data?.items)) {
    throw Error("Pesquisa indisponível");
  }
  return z.array(searchResultSchema).parse(data.items);
}

export async function lookupYouTube(ids: string[]): Promise<MusicTrack[]> {
  const list = z
    .array(z.string().regex(/^[\w-]{11}$/))
    .min(1)
    .max(10)
    .parse([...new Set(ids)]);
  if (!client) throw Error("Metadados requerem conta online");
  const { data, error } = await client.functions.invoke("youtube-search", {
    body: { ids: list },
  });
  if (error || !Array.isArray(data?.items)) {
    throw Error("Metadados indisponíveis");
  }
  return z.array(trackSchema).parse(data.items);
}
