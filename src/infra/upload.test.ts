import { describe, expect, it } from "vitest";
import { handle, presignR2 } from "../../supabase/functions/upload/index.js";

const env = (key: string) =>
  ({
    SUPABASE_URL: "https://proj.supabase.co",
    SUPABASE_ANON_KEY: "anon",
    R2_ACCOUNT_ID: "acct123",
    R2_BUCKET: "aura-files",
    R2_ACCESS_KEY_ID: "AKIA_TEST",
    R2_SECRET_ACCESS_KEY: "SECRET_TEST",
  })[key] ?? "";

describe("upload R2 edge function", () => {
  it("gera assinatura AWS SigV4 determinística para R2", async () => {
    const url = await presignR2({
      method: "PUT",
      sizeBytes: 4096,
      mimeType: "image/png",
      accountId: "acct123",
      bucket: "aura-files",
      accessKeyId: "AKIA_TEST",
      secretAccessKey: "SECRET_TEST",
      objectKey: "geral/1-foto.png",
      now: new Date("2026-12-17T21:00:00.000Z"),
    });
    expect(url).toContain(
      "https://acct123.r2.cloudflarestorage.com/aura-files/geral/1-foto.png",
    );
    expect(url).toContain("X-Amz-Algorithm=AWS4-HMAC-SHA256");
    expect(url).toContain("X-Amz-Signature=");
  });

  it("valida membro do canal, MIME e tamanho antes de emitir URL pré-assinada", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/auth/v1/user")) {
        return Response.json({ id: "11111111-1111-4111-8111-111111111111" });
      }
      if (url.includes("/rest/v1/members")) {
        return Response.json([
          { user_id: "11111111-1111-4111-8111-111111111111" },
        ]);
      }
      return Response.json([]);
    };

    const badMime = await handle(
      new Request("https://fn.test", {
        method: "POST",
        headers: { authorization: "Bearer tok" },
        body: JSON.stringify({
          room: "geral",
          filename: "virus.exe",
          mimeType: "application/x-msdownload",
          sizeBytes: 120,
        }),
      }),
      env,
      mockFetch,
    );
    expect(badMime.status).toBe(400);

    const ok = await handle(
      new Request("https://fn.test", {
        method: "POST",
        headers: { authorization: "Bearer tok" },
        body: JSON.stringify({
          room: "geral",
          filename: "diagrama.png",
          mimeType: "image/png",
          sizeBytes: 4096,
        }),
      }),
      env,
      mockFetch,
    );
    expect(ok.status).toBe(200);
    const payload = await ok.json();
    expect(payload.objectKey).toMatch(/^geral\/.*-diagrama\.png$/);
    expect(payload.url).toContain("X-Amz-Signature=");
    expect(new URL(payload.url).searchParams.get("X-Amz-SignedHeaders")).toBe(
      "content-length;content-type;host",
    );
  });
});

it("restringe o link do Worker ao arquivo, método, tamanho e MIME assinados", async () => {
  const { default: worker } = await import("../../cloudflare/anexos/worker.js");
  const config: Record<string, string> = {
    FILE_GATEWAY: "https://arquivo.test",
    FILE_SIGNING_KEY: "teste",
    SUPABASE_URL: "https://teste.invalid",
  };
  const send = async (input: RequestInfo | URL) =>
    Response.json(
      String(input).endsWith("/user")
        ? { id: "autor" }
        : [{ user_id: "autor" }],
    );
  const response = await handle(
    new Request("https://fn.test", {
      method: "POST",
      headers: { authorization: "Bearer teste" },
      body: JSON.stringify({
        room: "geral",
        filename: "doc.txt",
        mimeType: "text/plain",
        sizeBytes: 4,
      }),
    }),
    (k: string) => config[k],
    send,
  );
  const { url } = await response.json();
  const services = { ...config, FILES: { put: async () => ({}) } };
  const put = (bytes: number) =>
    new Request(url, {
      method: "PUT",
      body: "aura",
      headers: {
        "content-length": String(bytes),
        "content-type": "text/plain",
      },
    });
  expect((await worker.fetch(new Request(url), services)).status).toBe(403);
  expect((await worker.fetch(put(5), services)).status).toBe(400);
  expect((await worker.fetch(put(4), services)).status).toBe(201);
});
