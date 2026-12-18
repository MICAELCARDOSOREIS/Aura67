import { useEffect } from "react";
import { installGlobalMonitoring } from "../infra/telemetry";
export function useTelemetry() {
  useEffect(() => installGlobalMonitoring(), []);
}
