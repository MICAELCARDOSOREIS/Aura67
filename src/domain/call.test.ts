import { describe, expect, it } from "vitest";
import {
  canStartScreenShare,
  confirmConsent,
  initialConsent,
  requestConsent,
  revokeConsent,
} from "./call";

describe("consentimento de compartilhamento de tela", () => {
  it("exige solicitação e confirmação explícita antes de compartilhar", () => {
    expect(canStartScreenShare(initialConsent)).toBe(false);
    expect(() => confirmConsent(initialConsent)).toThrow(/Consentimento/);

    const awaiting = requestConsent(initialConsent);
    expect(awaiting.phase).toBe("awaiting_consent");
    expect(canStartScreenShare(awaiting)).toBe(false);

    const sharing = confirmConsent(awaiting, "2026-12-17T21:40:00.000Z");
    expect(canStartScreenShare(sharing)).toBe(true);
    expect(sharing.grantedAt).toBe("2026-12-17T21:40:00.000Z");

    const revoked = revokeConsent();
    expect(canStartScreenShare(revoked)).toBe(false);
  });
});
