// O mapa é definido somente no servidor. Uma reunião exclusiva por canal.
export async function handle(request, env, send = fetch) {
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
    const { room } = await request.json();
    if (typeof room !== "string" || !/^[\da-f-]{36}$/i.test(room))
      return reply(400);
    const auth = { authorization, apikey: env("SUPABASE_ANON_KEY") };
    const get = (path) =>
      send(env("SUPABASE_URL") + path, {
        headers: auth,
        signal: AbortSignal.timeout(8000),
      });
    const user = await get("/auth/v1/user");
    if (!user.ok) return reply(401);
    const { id } = await user.json();
    if (!id) return reply(401);
    const access = await get(
      "/rest/v1/channels?select=id&id=eq." + encodeURIComponent(room),
    );
    if (!access.ok || !(await access.json()).some((row) => row.id === room))
      return reply(403);
    const mapping = JSON.parse(env("CALL_ROOMS") || "{}");
    const meeting = mapping[room];
    if (
      !meeting ||
      Object.values(mapping).filter((m) => m === meeting).length !== 1
    )
      return reply(409);
    const account = env("CF_ACCOUNT_ID"),
      app = env("CF_APP_ID"),
      secret = env("CLOUDFLARE_API_TOKEN"),
      preset = env("CF_GUEST_PRESET");
    if (!account || !app || !secret || !preset) return reply(503);
    const participant = await send(
      "https://api.cloudflare.com/client/v4/accounts/" +
        encodeURIComponent(account) +
        "/realtime/kit/" +
        encodeURIComponent(app) +
        "/meetings/" +
        encodeURIComponent(meeting) +
        "/participants",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + secret,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          custom_participant_id: id,
          preset_name: preset,
        }),
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!participant.ok) return reply(502);
    const { data } = await participant.json();
    return data?.token ? reply(200, { token: data.token }) : reply(502);
  } catch {
    return reply(503);
  }
}
if (import.meta.main)
  Deno.serve((req) => handle(req, (key) => Deno.env.get(key)));
