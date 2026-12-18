import { it, expect, vi } from "vitest";
import { handle } from "../../supabase/functions/call/index.js";
const room = crypto.randomUUID();
const config: Record<string, string> = {
  SUPABASE_URL: "https://example.invalid",
  SUPABASE_ANON_KEY: "public",
  CALL_ROOMS: JSON.stringify({ [room]: "meeting" }),
  CF_ACCOUNT_ID: "account",
  CF_APP_ID: "app",
  CF_GUEST_PRESET: "guest",
  CLOUDFLARE_API_TOKEN: "private",
};
const request = () =>
  new Request("https://example.invalid", {
    method: "POST",
    headers: { authorization: "Bearer test" },
    body: JSON.stringify({ room, preset_name: "admin" }),
  });
it("não chama a Cloudflare se a política bloquear o canal", async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: "user" }))
    .mockResolvedValueOnce(Response.json([]));
  expect((await handle(request(), (k: string) => config[k], send)).status).toBe(
    403,
  );
  expect(send).toHaveBeenCalledTimes(2);
});
it("ignora o cargo enviado pelo navegador e devolve só o token de participante", async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: "user" }))
    .mockResolvedValueOnce(Response.json([{ id: room }]))
    .mockResolvedValueOnce(Response.json({ data: { token: "guest-token" } }));
  const result = await handle(request(), (k: string) => config[k], send);
  expect(await result.json()).toEqual({ token: "guest-token", role: "participant" });
  expect(JSON.parse(send.mock.calls[2][1].body)).toEqual({
    custom_participant_id: "user",
    preset_name: "guest",
  });
});

it("autoriza sinalização temporária só após validar a associação ao canal", async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: "user" }))
    .mockResolvedValueOnce(Response.json([{ id: room }]));
  const env: Record<string, string> = {
    CALL_GATEWAY: "wss://sala.test",
    CALL_SIGNING_KEY: "segredo",
    CALL_DIRECT_ONLY: "true",
    SUPABASE_URL: config.SUPABASE_URL,
  };
  const r = await handle(request(), (k: string) => env[k], send);
  const body = await r.json();
  expect(body.gateway).toBe(env.CALL_GATEWAY);
  const [data, sig] = body.token.split(".");
  const claim = JSON.parse(Buffer.from(data, "base64url").toString());
  expect(claim).toMatchObject({ room, uid: "user" });
  expect(claim.expires - Date.now()).toBeLessThanOrEqual(60000);
  expect(sig).toMatch(/^[a-f0-9]{64}$/);
  expect(body.token).not.toContain("segredo");
});

it("token direto carrega o papel de audiência para o Worker separar as vagas", async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: "user" }))
    .mockResolvedValueOnce(Response.json([{ id: room }]));
  const env: Record<string, string> = {
    CALL_GATEWAY: "wss://sala.test",
    CALL_SIGNING_KEY: "segredo",
    CALL_DIRECT_ONLY: "true",
    SUPABASE_URL: config.SUPABASE_URL,
  };
  const req = new Request("https://example.invalid", {
    method: "POST",
    headers: { authorization: "Bearer token" },
    body: JSON.stringify({ room, role: "audience" }),
  });
  const body = await (await handle(req, (k: string) => env[k], send)).json();
  const claim = JSON.parse(Buffer.from(body.token.split(".")[0], "base64url").toString());
  expect(claim.role).toBe("audience");
  expect(body.role).toBe("audience");
});

it("audiência no RealtimeKit usa o preset somente-recepção quando configurado", async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: "user" }))
    .mockResolvedValueOnce(Response.json([{ id: room }]))
    .mockResolvedValueOnce(Response.json({ data: { token: "viewer-token" } }));
  const env: Record<string, string> = { ...config, CF_AUDIENCE_PRESET: "viewer" };
  const req = new Request("https://example.invalid", {
    method: "POST",
    headers: { authorization: "Bearer token" },
    body: JSON.stringify({ room, role: "audience", preset_name: "admin" }),
  });
  const body = await (await handle(req, (k: string) => env[k], send)).json();
  expect(body).toEqual({ token: "viewer-token", role: "audience" });
  expect(JSON.parse(send.mock.calls[2][1].body)).toEqual({
    custom_participant_id: "user",
    preset_name: "viewer",
  });
});
