// Emite URLs pré-assinadas SigV4 para Cloudflare R2. Segredos permanecem apenas no servidor.
const ALLOWED_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
]);
const MAX_BYTES = 10 * 1024 * 1024;
const enc = new TextEncoder();

function hex(buffer) {
  return [...new Uint8Array(buffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmac(key, data) {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    typeof key === "string" ? enc.encode(key) : key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, enc.encode(data)));
}

async function sha256Hex(data) {
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(data)));
}

export async function presignR2({
  method,
  accountId,
  bucket,
  accessKeyId,
  secretAccessKey,
  objectKey,
  sizeBytes, mimeType,
  expiresSeconds = 300,
  now = new Date(),
}) {
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const encodedKey = objectKey
    .split("/")
    .map((s) => encodeURIComponent(s))
    .join("/");
  const canonicalUri = `/${encodeURIComponent(bucket)}/${encodedKey}`;
  const signed = method === "PUT" ? "content-length;content-type;host" : "host";
  const headers = method === "PUT" ? `content-length:${sizeBytes}\ncontent-type:${mimeType}\n` : "";
  const params = new URLSearchParams([
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${accessKeyId}/${credentialScope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(expiresSeconds)],
    ["X-Amz-SignedHeaders", signed],
  ]);
  params.sort();
  const canonicalQuery = params.toString();
  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQuery,
    headers + `host:${host}\n`,
    signed,
    "UNSIGNED-PAYLOAD",
  ].join("\n");
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = await hmac("AWS4" + secretAccessKey, dateStamp);
  const kRegion = await hmac(kDate, "auto");
  const kService = await hmac(kRegion, "s3");
  const kSigning = await hmac(kService, "aws4_request");
  const signature = hex(await hmac(kSigning, stringToSign));
  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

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
    const body = await request.json();
    const { action = "put", room, filename, mimeType, sizeBytes, objectKey } = body ?? {};
    if (typeof room !== "string" || !room) return reply(400);

    const auth = { authorization, apikey: env("SUPABASE_ANON_KEY") };
    const get = (path) =>
      send(env("SUPABASE_URL") + path, {
        headers: auth,
        signal: AbortSignal.timeout(8000),
      });
    const userRes = await get("/auth/v1/user");
    if (!userRes.ok) return reply(401);
    const { id: userId } = await userRes.json();
    if (!userId) return reply(401);

    const isDefaultRoom = ["geral", "música", "jogos"].includes(room);
    const accessPath = isDefaultRoom
      ? `/rest/v1/members?select=user_id&user_id=eq.${encodeURIComponent(userId)}`
      : `/rest/v1/channels?select=id&id=eq.${encodeURIComponent(room)}`;
    const access = await get(accessPath);
    if (!access.ok || (await access.json()).length === 0) return reply(403);

    const accountId = env("R2_ACCOUNT_ID");
    const bucket = env("R2_BUCKET");
    const accessKeyId = env("R2_ACCESS_KEY_ID");
    const secretAccessKey = env("R2_SECRET_ACCESS_KEY");
    const gateway = env("FILE_GATEWAY");
    const signingKey = env("FILE_SIGNING_KEY");
    const sign = async (options) => {
      if (!gateway || !signingKey) return presignR2(options);
      const token = JSON.stringify({method: options.method, key: options.objectKey,
        bytes: options.sizeBytes, mime: options.mimeType, expires: Date.now() + 300000});
      const url = new URL(gateway);
      url.searchParams.set("token",token);
      url.searchParams.set("sig",hex(await hmac(signingKey,token)));
      return url.toString();
    };
    if ((!gateway || !signingKey) && (!accountId || !bucket || !accessKeyId || !secretAccessKey)) {
      return reply(503, { error: "Armazenamento R2 não configurado" });
    }

    if (action === "get") {
      if (typeof objectKey !== "string" || !objectKey.startsWith(`${room}/`)) {
        return reply(400);
      }
      const metadata = await get(`/rest/v1/attachments?select=id&room=eq.${encodeURIComponent(room)}&object_key=eq.${encodeURIComponent(objectKey)}`);
      if (!metadata.ok || !(await metadata.json()).length) return reply(403);
      const url = await sign({
        method: "GET",
        accountId,
        bucket,
        accessKeyId,
        secretAccessKey,
        objectKey,
      });
      return reply(200, { url });
    }

    if (
      action !== "put" || !Number.isInteger(sizeBytes) ||
      typeof filename !== "string" ||
      !filename.trim() ||
      !ALLOWED_MIMES.has(mimeType) ||
      typeof sizeBytes !== "number" ||
      sizeBytes < 1 ||
      sizeBytes > MAX_BYTES
    ) {
      return reply(400, { error: "Arquivo inválido ou acima de 10 MB" });
    }

    const safe = filename.replace(/[^\w.\-]+/g, "_").slice(0, 80) || "arquivo";
    const key = `${room}/${userId}/${crypto.randomUUID()}-${safe}`;
    const url = await sign({
      method: "PUT",
      accountId,
      bucket,
      accessKeyId,
      secretAccessKey,
      objectKey: key, sizeBytes, mimeType,
    });
    return reply(200, { url, objectKey: key });
  } catch {
    return reply(503);
  }
}

if (import.meta.main) {
  Deno.serve((req) => handle(req, (key) => Deno.env.get(key)));
}
