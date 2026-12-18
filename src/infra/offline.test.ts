import { it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
function setup() {
  const origin = "https://aura.test";
  const handlers: Record<string, (e: unknown) => void> = {};
  const assets = ["/", "/_next/static/chat.js"];
  const cache = {
    match: vi.fn(async () => new Response("interface")),
    addAll: vi.fn(),
  };
  const caches = {
    open: async () => cache,
    keys: async () => ["aura1000-shell-old", "aura1000-shell-new", "outro"],
    delete: vi.fn(),
  };
  const self = {
    location: { origin },
    clients: { claim: vi.fn() },
    addEventListener: (n: string, fn: (e: unknown) => void) => {
      handlers[n] = fn;
    },
  };
  runInNewContext(readFileSync("scripts/worker.js", "utf8"), {
    version: "new",
    assets,
    caches,
    self,
    URL,
    Request,
    Set,
    fetch: vi.fn().mockRejectedValue(Error("offline")),
  });
  function intercept(path: string, options: RequestInit = {}) {
    const respondWith = vi.fn();
    handlers.fetch({
      request: {
        url: new URL(path, origin).href,
        mode: "navigate",
        method: options.method ?? "GET",
        headers: new Headers(options.headers),
      },
      respondWith,
    });
    return respondWith.mock.calls[0]?.[0] as Promise<Response> | undefined;
  }
  return { cache, caches, handlers, intercept };
}
it("recupera a interface offline sem interceptar conteúdo privado", async () => {
  const { intercept } = setup();
  expect(await (await intercept("/"))?.text()).toBe("interface");
  expect(await (await intercept("/_next/static/chat.js"))?.text()).toBe(
    "interface",
  );
  for (const path of [
    "/?code=abc",
    "/rest/v1/messages",
    "/auth/v1/user",
    "https://example.invalid/",
    "/sw.js",
  ])
    expect(intercept(path)).toBeUndefined();
  expect(intercept("/", { method: "POST" })).toBeUndefined();
  expect(
    intercept("/", { headers: { authorization: "Bearer test" } }),
  ).toBeUndefined();
  expect(intercept("/", { headers: { rsc: "1" } })).toBeUndefined();
});
it("instala sem cookies e remove somente versões antigas do cache do app", async () => {
  const { handlers, caches, cache } = setup();
  for (const name of ["install", "activate"]) {
    const waitUntil = vi.fn();
    handlers[name]({ waitUntil });
    await waitUntil.mock.calls[0][0];
  }
  const requests = cache.addAll.mock.calls[0][0] as Request[];
  expect(requests.map((req) => req.credentials)).toEqual(["omit", "omit"]);
  expect(caches.delete.mock.calls).toEqual([["aura1000-shell-old"]]);
});
