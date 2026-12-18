import { expect, it, vi } from "vitest";
import { generateKeyPairSync } from "node:crypto";
import { deliver, handle } from "../../supabase/functions/push/index.js";
it("recusa destinos arbitrários e assina avisos sem conteúdo", async () => {
  const { privateKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const jwk = privateKey.export({ format: "jwk" });
  const config: Record<string, string> = {
    SUPABASE_URL: "https://teste.supabase.co",
    VAPID_PRIVATE_KEY: jwk.d!,
    VAPID_PUBLIC_KEY: Buffer.concat([
      Buffer.from([4]),
      Buffer.from(jwk.x!, "base64url"),
      Buffer.from(jwk.y!, "base64url"),
    ]).toString("base64url"),
  };
  const env = (key: string) => config[key];
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
  expect(await deliver("https://example.org/privado", env, send)).toBe(400);
  expect(
    (
      await handle(
        new Request("https://teste.invalid", { method: "POST", body: "{}" }),
        env,
        send,
      )
    ).status,
  ).toBe(401);
  expect(send).not.toHaveBeenCalled();
  expect(
    await deliver("https://fcm.googleapis.com/fcm/send/abc", env, send),
  ).toBe(201);
  expect(send.mock.calls[0][1].headers.Authorization).toMatch(/^vapid t=/);
  expect(send.mock.calls[0][1].body.byteLength).toBe(0);
});
