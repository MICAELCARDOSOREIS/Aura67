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
    // Se o registro falhar, o app segue online normalmente: nada de
    // mensagem técnica para a pessoa nem ruído no console.
    void navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .catch(() => {});
  }, []);
  return null;
}
