// Pesquisa autenticada na YouTube Data API v3. Nunca expor YOUTUBE_API_KEY no cliente.
const CACHE_TTL_MS = 60_000;
const cache = new Map();

export function clearSearchCache() {
  cache.clear();
}

export async function handle(
  request,
  env,
  send = fetch,
  now = () => Date.now(),
) {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
      "authorization, apikey, x-client-info, content-type",
    "Cache-Control": "no-store",
  };
  const reply = (status, data = {}) => Response.json(data, { status, headers });
  if (request.method === "OPTIONS") return reply(200);
  if (request.method !== "POST") return reply(405);
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return reply(401);

  try {
    const body = await request.json();
    const q = typeof body?.q === "string" ? body.q.trim() : "";
    const ids = Array.isArray(body?.ids)
      ? [
          ...new Set(
            body.ids.filter(
              (id) => typeof id === "string" && /^[a-zA-Z0-9_-]{11}$/.test(id),
            ),
          ),
        ]
      : [];
    if ((!q || q.length > 80) && !(ids.length >= 1 && ids.length <= 10))
      return reply(400, { error: "Termo inválido" });

    const auth = { authorization, apikey: env("SUPABASE_ANON_KEY") };
    const userRes = await send(env("SUPABASE_URL") + "/auth/v1/user", {
      headers: auth,
      signal: AbortSignal.timeout(8000),
    });
    if (!userRes.ok) return reply(401);
    const user = await userRes.json();
    if (!user?.id) return reply(401);

    const apiKey = env("YOUTUBE_API_KEY");
    if (!apiKey) return reply(503, { error: "Pesquisa não configurada" });

    if (ids.length) {
      const cacheKey = "ids:" + ids.join(",");
      const cachedIds = cache.get(cacheKey);
      if (cachedIds && now() - cachedIds.at < CACHE_TTL_MS) {
        return reply(200, { items: cachedIds.items, cached: true });
      }
      const videoParams = new URLSearchParams({
        part: "snippet,contentDetails",
        id: ids.join(","),
      });
      const videoRes = await send(
        `https://www.googleapis.com/youtube/v3/videos?${videoParams.toString()}`,
        {
          headers: { "X-Goog-Api-Key": apiKey },
          signal: AbortSignal.timeout(10000),
        },
      );
      if (!videoRes.ok) return reply(502, { error: "YouTube indisponível" });
      const videoData = await videoRes.json();
      const metadata = (videoData.items ?? [])
        .map((item) => ({
          id: item?.id,
          title: item?.snippet?.title ?? "",
          channel: item?.snippet?.channelTitle ?? "",
          thumbnail:
            item?.snippet?.thumbnails?.default?.url ??
            `https://i.ytimg.com/vi/${item?.id}/default.jpg`,
          duration: item?.contentDetails?.duration ?? "",
        }))
        .filter(
          (item) =>
            typeof item.id === "string" && /^[a-zA-Z0-9_-]{11}$/.test(item.id),
        );
      if (cache.size >= 200) cache.delete(cache.keys().next().value);
      cache.set(cacheKey, { at: now(), items: metadata });
      return reply(200, { items: metadata, cached: false });
    }

    const key = q.toLocaleLowerCase("pt-BR");
    const cached = cache.get(key);
    if (cached && now() - cached.at < CACHE_TTL_MS) {
      return reply(200, { items: cached.items, cached: true });
    }

    const params = new URLSearchParams({
      part: "snippet",
      type: "video",
      videoEmbeddable: "true",
      maxResults: "6",
      q,
    });
    const ytRes = await send(
      `https://www.googleapis.com/youtube/v3/search?${params.toString()}`,
      {
        headers: { "X-Goog-Api-Key": apiKey },
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!ytRes.ok) return reply(502, { error: "YouTube indisponível" });
    const data = await ytRes.json();
    const items = (data.items ?? [])
      .map((item) => ({
        id: item?.id?.videoId,
        title: item?.snippet?.title ?? "",
        channel: item?.snippet?.channelTitle ?? "",
        thumbnail: item?.snippet?.thumbnails?.default?.url ?? "",
        duration: "",
      }))
      .filter(
        (item) =>
          typeof item.id === "string" && /^[a-zA-Z0-9_-]{11}$/.test(item.id),
      );

    if (cache.size >= 200) cache.delete(cache.keys().next().value);
    cache.set(key, { at: now(), items });
    return reply(200, { items, cached: false });
  } catch {
    return reply(503);
  }
}

if (import.meta.main) {
  Deno.serve((req) => handle(req, (key) => Deno.env.get(key)));
}
