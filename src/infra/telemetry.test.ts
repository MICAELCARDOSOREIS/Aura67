import { beforeEach, describe, expect, it } from "vitest";
import { clearEvents, recentEvents, recordEvent } from "./telemetry";

describe("telemetria sem PII", () => {
  beforeEach(() => clearEvents());

  it("armazena eventos estruturados com limite de buffer", () => {
    for (let i = 0; i < 60; i++) {
      recordEvent("send_latency", `msg_${i}`, { durationMs: 12.6, ok: true });
    }
    const list = recentEvents();
    expect(list).toHaveLength(50);
    expect(list[0].name).toBe("msg_10");
    expect(list.at(-1)?.durationMs).toBe(13);
  });

  it("envia beacon quando endpoint está configurado sem lançar erro", () => {
    const prev = process.env.NEXT_PUBLIC_TELEMETRY_ENDPOINT;
    process.env.NEXT_PUBLIC_TELEMETRY_ENDPOINT = "https://telemetry.example/v1";
    const sent: string[] = [];
    try {
      recordEvent(
        "connectivity",
        "online",
        { ok: true },
        (url, body) => sent.push(`${url}:${body}`),
      );
      expect(sent).toHaveLength(1);
      expect(sent[0]).toContain("https://telemetry.example/v1");
      expect(sent[0]).toContain('"kind":"connectivity"');
    } finally {
      if (prev === undefined) delete process.env.NEXT_PUBLIC_TELEMETRY_ENDPOINT;
      else process.env.NEXT_PUBLIC_TELEMETRY_ENDPOINT = prev;
    }
  });
});
