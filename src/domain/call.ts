export type ScreenSharePhase = "idle" | "awaiting_consent" | "sharing";

export type ScreenShareConsent = {
  phase: ScreenSharePhase;
  grantedAt: string | null;
};

export const initialConsent: ScreenShareConsent = {
  phase: "idle",
  grantedAt: null,
};

export function requestConsent(state: ScreenShareConsent): ScreenShareConsent {
  if (state.phase === "sharing") return state;
  return { phase: "awaiting_consent", grantedAt: null };
}

export function confirmConsent(
  state: ScreenShareConsent,
  now = new Date().toISOString(),
): ScreenShareConsent {
  if (state.phase !== "awaiting_consent") {
    throw Error("Consentimento explícito não solicitado.");
  }
  return { phase: "sharing", grantedAt: now };
}

export function revokeConsent(): ScreenShareConsent {
  return { phase: "idle", grantedAt: null };
}

export function canStartScreenShare(state: ScreenShareConsent): boolean {
  return state.phase === "sharing" && state.grantedAt !== null;
}

export type ShareMode = "screen" | "game";
