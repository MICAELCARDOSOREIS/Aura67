import { useEffect, useRef, useState } from "react";
import { join, type CallSession } from "../infra/call";
import {
  idleMedia,
  type Device,
  type StreamSettings,
} from "../infra/directCall";
import { recordEvent } from "../infra/telemetry";
import {
  confirmConsent,
  initialConsent,
  requestConsent,
  revokeConsent,
  type ScreenShareConsent,
  type ShareMode,
} from "../domain/call";

export function useCall(room: string, nickname: string) {
  const mount = useRef<HTMLDivElement>(null);
  const session = useRef<CallSession | null>(null);
  const [media, setMedia] = useState(idleMedia);
  const [busy, setBusy] = useState(false);
  const [choice, choose] = useState<ShareMode | "video">("video");
  const [mode, setMode] = useState<ShareMode>("screen");
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [connectError, setConnectError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [notice, tell] = useState("");
  const [consent, setConsent] = useState<ScreenShareConsent>(initialConsent);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    tell("Conectando…");
    setReady(false);
    setConnectError(false);
    setConsent(
      choice === "video" ? initialConsent : requestConsent(initialConsent),
    );
    join(
      room,
      controller.signal,
      (state) => {
        if (controller.signal.aborted) return;
        setMedia(state);
        if (!state.screen) {
          setConsent((c) => (c.phase === "sharing" ? revokeConsent() : c));
          tell(state.error ?? "");
        } else if (state.error) tell(state.error);
      },
      nickname,
    )
      .then((callSession) => {
        if (!controller.signal.aborted) {
          session.current = callSession;
          mount.current?.replaceChildren(callSession.ui);
          setReady(true);
          setConnectError(false);
          tell("");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setConnectError(true);
          tell("Chamada indisponível. Verifique se o canal está configurado.");
        }
      });
    return () => {
      session.current = null;
      setReady(false);
      setConsent(revokeConsent());
      controller.abort();
    };
  }, [active, room, choice, attempt, nickname]);

  async function confirmScreenShare() {
    const current = session.current;
    if (!current) return;
    setBusy(true);
    try {
      const granted = confirmConsent(consent);
      await current.startScreenShare(mode);
      if (current !== session.current) return;
      setConsent(granted);
      recordEvent("call_consent", "screen_share_started", { ok: true });
      tell("");
    } catch {
      if (current !== session.current) return;
      setConsent(revokeConsent());
      recordEvent("call_consent", "screen_share_denied", { ok: false });
      tell("Não foi possível iniciar o compartilhamento de tela.");
    } finally {
      setBusy(false);
    }
  }

  async function stopScreenShare() {
    try {
      await session.current?.stopScreenShare();
    } catch {
      tell(
        "Não foi possível confirmar a parada. Interrompa a captura pelo navegador ou saia da chamada.",
      );
      return;
    }
    setConsent(revokeConsent());
    recordEvent("call_consent", "screen_share_stopped", { ok: true });
    tell("");
  }

  return {
    mount,
    notice,
    ready,
    active,
    connectError,
    busy,
    media,
    direct: ready && session.current?.direct === true,
    canSetStreamSettings: ready && !!session.current?.setStreamSettings,
    choice,
    choose,
    game: mode === "game",
    enter: () => {
      if (choice !== "video") setMode(choice);
      setActive(true);
    },
    retry: () => setAttempt((current) => current + 1),
    toggle: async (device: Device) => {
      setBusy(true);
      try {
        await session.current?.toggle(device, !media[device]);
      } catch (error) {
        const reason = error as DOMException;
        tell(
          device === "video" &&
            ["NotAllowedError", "PermissionDeniedError", "SecurityError"].includes(reason?.name)
            ? "Câmera bloqueada pelo navegador."
            : device === "video"
              ? "Não foi possível iniciar a câmera. Confira as permissões do navegador."
              : "Confira as permissões de microfone no navegador.",
        );
      } finally {
        setBusy(false);
      }
    },
    setStreamSettings: async (settings: StreamSettings) => {
      setBusy(true);
      try {
        await session.current?.setStreamSettings(settings);
        tell("");
      } catch {
        tell("Não foi possível aplicar essa qualidade. Tente uma opção menor.");
      } finally {
        setBusy(false);
      }
    },
    consent,
    title: !active
      ? "Chamada"
      : consent.phase === "sharing"
        ? mode === "game"
          ? "Jogo ao vivo"
          : "Tela compartilhada"
        : choice === "game"
          ? "Go Live"
          : choice === "screen"
            ? "Compartilhamento de tela"
            : "Chamada",
    askScreenShare: (next: ShareMode) => {
      setMode(next);
      setConsent((c) => requestConsent(c));
    },
    cancelScreenShare: () => setConsent(revokeConsent()),
    confirmScreenShare,
    stopScreenShare,
  };
}
