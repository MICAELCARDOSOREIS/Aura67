import { expect, it, vi } from "vitest";

it("lê anexos únicos e preserva o histórico durante a migração", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://teste.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "teste");
  const file = { object_key: "geral/1/doc", filename: "doc.pdf" };
  const message = { id: crypto.randomUUID(), room: "geral", body: "Olá" };
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json([{ ...message, attachments: file }]))
    .mockResolvedValueOnce(Response.json({ code: "PGRST200" }, { status: 400 }))
    .mockResolvedValueOnce(Response.json([message]))
    .mockResolvedValueOnce(Response.json({ code: "42501" }, { status: 403 }));
  vi.stubGlobal("fetch", request);
  try {
    const { chat } = await import("./container");
    expect((await chat.history("geral"))[0].attachments).toEqual([file]);
    expect(await chat.history("geral")).toEqual([message]);
    await expect(chat.history("geral")).rejects.toMatchObject({code:"42501"});
    expect(request).toHaveBeenCalledTimes(4);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
