import { expect, it, vi } from "vitest";
import { messageSearchPattern } from "./messageSearch";

it("trata o termo como literal, sem curingas", () => {
  expect(messageSearchPattern("100%_pronto*")).toBe("100%_pronto\\*");
  expect(messageSearchPattern("a.b(c)[d]\\e")).toBe("a\\.b\\(c\\)\\[d\\]\\\\e");
  expect(messageSearchPattern("Olá mundo")).toBe("Olá mundo");
});

it("busca no servidor filtra sala e corpo, recentes primeiro até 100", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://teste.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "teste");
  const message = { id: crypto.randomUUID(), room: "geral", body: "100% pronto" };
  const request = vi.fn().mockResolvedValue(Response.json([message]));
  vi.stubGlobal("fetch", request);
  try {
    const { chat } = await import("./container");
    expect(await chat.search("geral", "100% pronto*")).toEqual([message]);
    const url = new URL(request.mock.calls[0][0] as string);
    expect(url.pathname).toBe("/rest/v1/messages");
    expect(url.searchParams.get("room")).toBe("eq.geral");
    expect(url.searchParams.get("body")).toBe("imatch.100% pronto\\*");
    expect(url.searchParams.get("order")).toBe("created.desc,id.desc");
    expect(url.searchParams.get("limit")).toBe("100");
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
