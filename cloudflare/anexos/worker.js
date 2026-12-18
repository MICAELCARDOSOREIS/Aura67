const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "PUT,GET,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
export default {
  async fetch(request, env) {
    const reply = (status) => new Response(null, {status, headers:cors});
    if (request.method === "OPTIONS") return reply(204);
    if (!env.FILE_SIGNING_KEY || !["GET","PUT"].includes(request.method)) return reply(403);
    const url = new URL(request.url);
    const token = url.searchParams.get("token");
    const sig = url.searchParams.get("sig");
    if (!token || !/^[a-f0-9]{64}$/.test(sig)) return reply(403);
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey("raw",enc.encode(env.FILE_SIGNING_KEY),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
    const valid = await crypto.subtle.verify("HMAC",key,Uint8Array.from(sig.match(/../g),x=>parseInt(x,16)),enc.encode(token));
    if (!valid) return reply(403);
    const file = JSON.parse(token);
    if (file.expires <= Date.now() || file.method !== request.method) return reply(403);
    if (file.method === "PUT") {
      if (!request.body || Number(request.headers.get("content-length")) !== file.bytes ||
        file.bytes > 10485760 || request.headers.get("content-type") !== file.mime) return reply(400);
      const stored = await env.FILES.put(file.key,request.body,{onlyIf:{etagDoesNotMatch:"*"},httpMetadata:{contentType:file.mime}});
      return reply(stored ? 201 : 412);
    }
    const object = await env.FILES.get(file.key);
    if (!object) return reply(404);
    return new Response(object.body,{headers:{...cors,"Content-Type":"application/octet-stream","Content-Disposition":"attachment"}});
  }
};
