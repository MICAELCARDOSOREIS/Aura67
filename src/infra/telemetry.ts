export type TelemetryKind =
  | "error"
  | "send_latency"
  | "connectivity"
  | "upload"
  | "call_consent";

export type TelemetryEvent = {
  kind: TelemetryKind;
  name: string;
  durationMs?: number;
  ok?: boolean;
  at: string;
};

const MAX_BUFFER = 50;
const buffer: TelemetryEvent[] = [];

export function recordEvent(
  kind: TelemetryKind,
  name: string,
  extra: { durationMs?: number; ok?: boolean } = {},
  sender?: (endpoint: string, body: string) => void,
): TelemetryEvent {
  const event: TelemetryEvent = {
    kind,
    name: name.slice(0, 64),
    ...(typeof extra.durationMs === "number"
      ? { durationMs: Math.max(0, Math.round(extra.durationMs)) }
      : {}),
    ...(typeof extra.ok === "boolean" ? { ok: extra.ok } : {}),
    at: new Date().toISOString(),
  };
  buffer.push(event);
  if (buffer.length > MAX_BUFFER) buffer.shift();

  const endpoint = process.env.NEXT_PUBLIC_TELEMETRY_ENDPOINT;
  if (endpoint) {
    const payload = JSON.stringify(event);
    try {
      if (sender) {
        sender(endpoint, payload);
      } else if (typeof navigator !== "undefined" && navigator.sendBeacon) {
        navigator.sendBeacon(endpoint, payload);
      }
    } catch {
      // Telemetria nunca interrompe a interface.
    }
  }
  return event;
}

export function recentEvents(): readonly TelemetryEvent[] {
  return [...buffer];
}

export function clearEvents(): void {
  buffer.length = 0;
}

export function installGlobalMonitoring(): () => void {
  if (typeof window === "undefined") return () => {};
  const onError = () =>
    recordEvent("error", "window_error", { ok: false });
  const onRejection = () =>
    recordEvent("error", "unhandled_rejection", { ok: false });
  const onOnline = () => recordEvent("connectivity", "online", { ok: true });
  const onOffline = () => recordEvent("connectivity", "offline", { ok: false });
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
  };
}
