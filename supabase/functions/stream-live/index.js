const MAIN_ROOMS = new Set(["geral", "música", "jogos"]);
const STALE_MS = 45_000;

export async function handle(request, env, send = fetch) {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
      "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
  };
  const reply = (status, data = {}) => Response.json(data, { status, headers });
  if (request.method === "OPTIONS") return reply(200);
  if (request.method !== "POST") return reply(405);

  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return reply(401);

  try {
    const body = await request.json();
    const room = body?.room;
    const action = body?.action ?? "start";
    if (
      !["start", "heartbeat", "stop"].includes(action) ||
      typeof room !== "string" ||
      (!MAIN_ROOMS.has(room) && !/^[\da-f-]{36}$/i.test(room))
    ) {
      return reply(400);
    }

    const base = env("SUPABASE_URL")?.replace(/\/$/, "");
    const apiKey = env("SUPABASE_ANON_KEY");
    if (!base || !apiKey) return reply(503);
    const authHeaders = { authorization, apikey: apiKey };
    const userResponse = await send(base + "/auth/v1/user", {
      headers: authHeaders,
      signal: AbortSignal.timeout(8000),
    });
    if (!userResponse.ok) return reply(401);
    const user = await userResponse.json();
    const id = user?.id;
    if (!id) return reply(401);

    const db = (path, init = {}) =>
      send(base + "/rest/v1/" + path, {
        ...init,
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
          ...init.headers,
        },
        signal: AbortSignal.timeout(8000),
      });
    const roomFilter = "room=eq." + encodeURIComponent(room);
    const cloudflareAccount = env("CF_ACCOUNT_ID");
    const cloudflareToken = env("CLOUDFLARE_API_TOKEN");
    const cloudflareInputUrl = (uid) =>
      "https://api.cloudflare.com/client/v4/accounts/" +
      encodeURIComponent(cloudflareAccount) +
      "/stream/live_inputs/" +
      encodeURIComponent(uid);
    const deleteInput = async (uid) =>
      send(cloudflareInputUrl(uid), {
        method: "DELETE",
        headers: { Authorization: "Bearer " + cloudflareToken },
        signal: AbortSignal.timeout(10000),
      });

    if (action === "stop") {
      const found = await db(
        "live_broadcasts?select=host,input_uid&" + roomFilter,
      );
      if (!found.ok) return reply(503);
      const row = (await found.json())[0];
      if (!row) return reply(200, { stopped: false });
      if (row.host !== id) return reply(403);
      if (!cloudflareAccount || !cloudflareToken) return reply(503);
      const removedInput = await deleteInput(row.input_uid);
      if (!removedInput.ok && removedInput.status !== 404) return reply(502);
      const removedRow = await db(
        "live_broadcasts?" + roomFilter + "&host=eq." + encodeURIComponent(id),
        { method: "DELETE", headers: { Prefer: "return=minimal" } },
      );
      if (!removedRow.ok) return reply(503);
      return reply(200, { stopped: true });
    }

    const original = MAIN_ROOMS.has(room);
    const accessPath = original
      ? "/rest/v1/members?select=user_id&user_id=eq." + encodeURIComponent(id)
      : "/rest/v1/channels?select=id&id=eq." + encodeURIComponent(room);
    const access = await send(base + accessPath, {
      headers: authHeaders,
      signal: AbortSignal.timeout(8000),
    });
    if (!access.ok) return reply(403);
    const accessRows = await access.json();
    if (
      !Array.isArray(accessRows) ||
      !accessRows.some((row) =>
        original ? row.user_id === id : row.id === room,
      )
    ) {
      return reply(403);
    }

    if (action === "heartbeat") {
      const updated = await db(
        "live_broadcasts?" + roomFilter + "&host=eq." + encodeURIComponent(id),
        {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify({ heartbeat_at: new Date().toISOString() }),
        },
      );
      if (!updated.ok) return reply(503);
      const rows = await updated.json();
      return Array.isArray(rows) && rows.length
        ? reply(200, { active: true })
        : reply(404);
    }

    const account = cloudflareAccount;
    const token = cloudflareToken;
    if (!account || !token) return reply(503);
    const current = await db(
      "live_broadcasts?select=host,input_uid,heartbeat_at&" + roomFilter,
    );
    if (!current.ok) return reply(503);
    const existing = (await current.json())[0];
    if (existing) {
      const age = Date.now() - Date.parse(existing.heartbeat_at);
      if (Number.isFinite(age) && age < STALE_MS) return reply(409);
      const staleInput = await deleteInput(existing.input_uid);
      if (!staleInput.ok && staleInput.status !== 404) return reply(502);
      const staleRow = await db("live_broadcasts?" + roomFilter, {
        method: "DELETE",
        headers: { Prefer: "return=minimal" },
      });
      if (!staleRow.ok) return reply(503);
    }

    const created = await send(
      "https://api.cloudflare.com/client/v4/accounts/" +
        encodeURIComponent(account) +
        "/stream/live_inputs",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          meta: { name: "aura1000-" + room + "-" + id },
          recording: { mode: "off" },
          preferLowLatency: true,
        }),
        signal: AbortSignal.timeout(10000),
      },
    );
    const createdBody = await created.json();
    const uid = createdBody?.result?.uid;
    const publishUrl = createdBody?.result?.webRTC?.url;
    const playbackUrl = createdBody?.result?.webRTCPlayback?.url;
    if (
      !created.ok ||
      !createdBody?.success ||
      !uid ||
      !publishUrl ||
      !playbackUrl
    ) {
      if (uid) await deleteInput(uid).catch(() => {});
      return reply(502);
    }

    const saved = await db("live_broadcasts", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        room,
        host: id,
        input_uid: uid,
        playback_url: playbackUrl,
        heartbeat_at: new Date().toISOString(),
      }),
    });
    if (!saved.ok) {
      await deleteInput(uid).catch(() => {});
      return reply(saved.status === 409 ? 409 : 503);
    }

    // Só o publicador autenticado recebe a URL secreta de publicação.
    return reply(200, { uid, publishUrl });
  } catch {
    return reply(503);
  }
}

if (import.meta.main)
  Deno.serve((request) => handle(request, (key) => Deno.env.get(key)));
