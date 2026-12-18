"use client";
import { useEffect } from "react";

/**
 * Registro do service worker (abertura offline). O aviso visual de
 * "sem conexão" vive na página; aqui não há UI para não duplicar live regions.
 */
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
