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
    const { room, role: requestedRole } = await request.json();
    // Papel da live: audiência assiste somente-recepção e não ocupa vaga
    // de quem publica. Qualquer valor fora da lista vira participante.
    const role = ["host","audience"].includes(requestedRole) ? requestedRole : "participant";
    const original = ["geral","música","jogos"].includes(room);
    if (!original && (typeof room !== "string" || !/^[\da-f-]{36}$/i.test(room)))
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
    const access = await get(original
      ? "/rest/v1/members?select=user_id&user_id=eq."+encodeURIComponent(id)
      : "/rest/v1/channels?select=id&id=eq." + encodeURIComponent(room));
    if (!access.ok || !(await access.json()).some((row) => original ? row.user_id===id : row.id===room))
      return reply(403);
    const gateway=env("CALL_GATEWAY"), secretKey=env("CALL_SIGNING_KEY");
    // Preferência: RealtimeKit (SFU) sempre que configurado — ele redistribui
    // o fluxo e a audiência da live escala muito além da malha direta.
    // O modo direto (mesh) só entra com CALL_DIRECT_ONLY=true ou sem CF_APP_ID:
    // até 4 publicadores + audiência somente-recepção (teto no Worker).
    if(gateway && secretKey && !env("CF_APP_ID") && env("CALL_DIRECT_ONLY") === "true") {
      const enc=new TextEncoder();
      const data=btoa(JSON.stringify({room:encodeURIComponent(room),uid:id,role,expires:Date.now()+60000}))
        .replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
      const key=await crypto.subtle.importKey("raw",enc.encode(secretKey),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
      const signature=await crypto.subtle.sign("HMAC",key,enc.encode(data));
      const sig=Array.from(new Uint8Array(signature),b=>b.toString(16).padStart(2,"0")).join("");
      return reply(200,{gateway,token:data+"."+sig, role});
    }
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
      preset = role === "audience" ? (env("CF_AUDIENCE_PRESET") || env("CF_GUEST_PRESET")) : env("CF_GUEST_PRESET");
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
    return data?.token ? reply(200, { token: data.token, role }) : reply(502);
  } catch {
    return reply(503);
  }
}
if (import.meta.main)
  Deno.serve((req) => handle(req, (key) => Deno.env.get(key)));
