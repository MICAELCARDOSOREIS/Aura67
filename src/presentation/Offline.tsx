"use client";
import { useEffect } from "react";
export function Offline() {
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator) ||
      !window.isSecureContext ||
      "__TAURI_INTERNALS__" in window
    )
      return;
    void navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .catch(() => console.warn("Abertura offline indisponível."));
  }, []);
  return null;
}
