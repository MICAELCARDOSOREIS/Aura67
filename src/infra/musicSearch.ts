import { z } from "zod";
import { client, isLocalGuest } from "./container";

export const searchResultSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{11}$/),
  title: z.string(),
  channel: z.string(),
  thumbnail: z.string(),
});

export type MusicSearchResult = z.infer<typeof searchResultSchema>;

export async function searchYouTube(
  query: string,
): Promise<MusicSearchResult[]> {
  const q = z.string().trim().min(1).max(80).parse(query);
  if (!client || isLocalGuest()) throw Error("Pesquisa requer conta online");
  const { data, error } = await client.functions.invoke("youtube-search", {
    body: { q },
  });
  if (error || !Array.isArray(data?.items)) {
    throw Error("Pesquisa indisponível");
  }
  return z.array(searchResultSchema).parse(data.items);
}
