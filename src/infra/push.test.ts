import { describe, expect, it } from "vitest";
import { base64UrlToUint8Array, pushSupportState } from "./push";

describe("notificações push", () => {
  it("decodifica chave pública VAPID base64url para Uint8Array", () => {
    const bytes = base64UrlToUint8Array("AQAB");
    expect([...bytes]).toEqual([1, 0, 1]);
  });

  it("reporta estado não suportado em ambiente Node sem Notification/PushManager", () => {
    expect(pushSupportState()).toBe("unsupported");
  });
});
