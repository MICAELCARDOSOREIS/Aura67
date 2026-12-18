import { onlineManager } from "@tanstack/react-query";
import { expect, it } from "vitest";
import { createCache } from "./queryClient";
it("lê e escreve localmente sem internet enquanto operações remotas aguardam", async () => {
  const previous = onlineManager.isOnline();
  const cache = createCache(true);
  try {
    onlineManager.setOnline(false);
    expect(
      await cache.fetchQuery({ queryKey: ["test"], queryFn: async () => 42 }),
    ).toBe(42);
    const send = cache
      .getMutationCache()
      .build(cache, { mutationFn: async () => true });
    expect(await send.execute(undefined)).toBe(true);
    expect(createCache(false).getDefaultOptions().mutations?.networkMode).toBe(
      "online",
    );
  } finally {
    onlineManager.setOnline(previous);
    cache.clear();
  }
});
