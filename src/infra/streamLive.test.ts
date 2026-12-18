import { expect, it } from "vitest";
import { handle } from "../../supabase/functions/stream-live/index.js";
import {
  findLiveBroadcast,
  liveAvailable,
  startLivePresence,
} from "./streamLive";

it("Edge Function stream-live está desativada com mensagem clara (sem 502 cru)", async () => {
  const preflight = await handle(
    new Request("https://supabase.example/functions/v1/stream-live", {
      method: "OPTIONS",
    }),
  );
  expect(preflight.status).toBe(200);
  const response = await handle(
    new Request("https://supabase.example/functions/v1/stream-live", {
      method: "POST",
      body: JSON.stringify({ action: "start", room: "geral" }),
    }),
  );
  expect(response.status).toBe(410);
  const body = await response.json();
  expect(body.error).toContain("desativada");
  expect(body.error).not.toContain("502");
});

it("presença da live não depende da Edge Function nem de secrets do Stream", async () => {
  // Sem Supabase configurado no teste, a presença fica indisponível com
  // erro amigável — nunca uma chamada ao Cloudflare Stream.
  if (!liveAvailable) {
    await expect(findLiveBroadcast("geral")).resolves.toBeNull();
    await expect(startLivePresence("geral", "Micael")).rejects.toThrow(
      "sessão conectada",
    );
  }
});
