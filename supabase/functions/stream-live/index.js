// Cria uma entrada privada de Cloudflare Stream Live após validar sessão e canal.
export async function handle(request, env, send = fetch) {
  const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type", "Cache-Control": "no-store" };
  const reply = (status, data = {}) => Response.json(data, { status, headers });
  if (request.method === "OPTIONS") return reply(200);
  if (request.method !== "POST") return reply(405);
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return reply(401);
  try {
    const { room } = await request.json();
    const original = ["geral", "música", "jogos"].includes(room);
    if (!original && (typeof room !== "string" || !/^[\da-f-]{36}$/i.test(room))) return reply(400);
    const auth = { authorization, apikey: env("SUPABASE_ANON_KEY") };
    const get = (path) => send(env("SUPABASE_URL") + path, { headers: auth, signal: AbortSignal.timeout(8000) });
    const user = await get("/auth/v1/user");
    if (!user.ok) return reply(401);
    const { id } = await user.json();
    const access = await get(original ? "/rest/v1/members?select=user_id&user_id=eq." + encodeURIComponent(id) : "/rest/v1/channels?select=id&id=eq." + encodeURIComponent(room));
    if (!access.ok || !(await access.json()).length) return reply(403);
    const account = env("CF_ACCOUNT_ID"), token = env("CLOUDFLARE_API_TOKEN");
    if (!account || !token) return reply(503);
    const created = await send(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/stream/live_inputs`, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ meta: { name: `aura1000-${room}-${id}` }, recording: { mode: "off" }, preferLowLatency: true }), signal: AbortSignal.timeout(10000),
    });
    const body = await created.json();
    if (!created.ok || !body?.success || !body?.result?.uid) return reply(502);
    // A chave RTMPS é secreta: retornada apenas ao membro autorizado e nunca registrada.
    return reply(200, { uid: body.result.uid, rtmps: body.result.rtmps, playback: body.result.webRTC?.url ?? `https://customer-${env("CF_STREAM_CUSTOMER_CODE")}.cloudflarestream.com/${body.result.uid}/iframe` });
  } catch { return reply(503); }
}
if (import.meta.main) Deno.serve((req) => handle(req, (key) => Deno.env.get(key)));
