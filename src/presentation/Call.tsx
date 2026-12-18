import { useEffect, useRef, useState } from "react";
import {
  MonitorUp,
  Video,
  Gamepad2,
  Check,
  X,
  Mic,
  MicOff,
  VideoOff,
} from "lucide-react";
import { Button } from "./button";
import { join, type CallSession } from "../infra/call";
import { idleMedia, type Device } from "../infra/directCall";
import { recordEvent } from "../infra/telemetry";
import {
  confirmConsent,
  initialConsent,
  requestConsent,
  revokeConsent,
  type ScreenShareConsent,
  type ShareMode,
} from "../domain/call";
function useCall(room: string) {
  const dialog = useRef<HTMLDialogElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const session = useRef<CallSession | null>(null);
  const [media, setMedia] = useState(idleMedia);
  const [busy, setBusy] = useState(false);
  const [choice, choose] = useState<ShareMode | "video">("video");
  const [mode, setMode] = useState<ShareMode>("screen");
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [notice, tell] = useState("");
  const [consent, setConsent] = useState<ScreenShareConsent>(initialConsent);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    tell("Conectando…");
    setReady(false);
    setConsent(
      choice === "video" ? initialConsent : requestConsent(initialConsent),
    );
    join(room, controller.signal, (state) => {
      if (controller.signal.aborted) return;
      setMedia(state);
      if (!state.screen) {
        setConsent((c) => (c.phase === "sharing" ? revokeConsent() : c));
        tell(state.error ?? "");
      }
    })
      .then((callSession) => {
        if (!controller.signal.aborted) {
          session.current = callSession;
          mount.current?.replaceChildren(callSession.ui);
          setReady(true);
          tell("");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          tell("Chamada indisponível. Verifique se o canal está configurado.");
      });
    return () => {
      session.current = null;
      setReady(false);
      setConsent(revokeConsent());
      controller.abort();
    };
  }, [active, room, choice]);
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
      tell(
        mode === "game"
          ? "Jogo ao vivo neste canal."
          : "Compartilhando tela com este canal.",
      );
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
    tell("Compartilhamento de tela encerrado.");
  }
  return {
    dialog,
    mount,
    notice,
    ready,
    active,
    busy,
    media,
    direct: ready && !!session.current?.toggle,
    choice,
    choose,
    game: mode === "game",
    enter: () => {
      if (choice !== "video") setMode(choice);
      setActive(true);
    },
    toggle: async (device: Device) => {
      setBusy(true);
      try {
        await session.current?.toggle?.(device, !media[device]);
      } catch {
        tell("Confira as permissões de câmera e microfone no navegador.");
      } finally {
        setBusy(false);
      }
    },
    consent,
    askScreenShare: (next: ShareMode) => {
      setMode(next);
      setConsent((c) => requestConsent(c));
    },
    cancelScreenShare: () => setConsent(revokeConsent()),
    confirmScreenShare,
    stopScreenShare,
    open: () => {
      choose("video");
      dialog.current?.showModal();
      tell("");
      setMedia(idleMedia);
    },
    close: () => {
      setConsent(revokeConsent());
      setActive(false);
    },
  };
}
export function Call({ room }: { room: string }) {
  const vm = useCall(room);
  if (process.env.NEXT_PUBLIC_CALLS !== "true") return null;
  return (
    <>
      <Button variant="ghost" title="Chamada" onClick={vm.open}>
        <Video size={16} />
        Chamada
      </Button>
      <dialog
        className="call-dialog"
        data-active={vm.active}
        aria-labelledby="call-dialog-title"
        ref={vm.dialog}
        onClose={vm.close}
      >
        <div className="call-dialog-head">
          <div>
            <p className="eyebrow">Conversa ao vivo</p>
            <h2 id="call-dialog-title">Chamada</h2>
          </div>
          <div className="conversation-actions">
            {vm.ready && vm.consent.phase === "idle" && (
              <>
                <Button
                  disabled={vm.busy}
                  variant="ghost"
                  onClick={() => vm.askScreenShare("screen")}
                >
                  <MonitorUp size={16} />
                  Compartilhar tela
                </Button>
                <Button
                  disabled={vm.busy}
                  variant="ghost"
                  onClick={() => vm.askScreenShare("game")}
                >
                  <Gamepad2 size={18} />
                  Go Live
                </Button>
              </>
            )}
            {vm.consent.phase === "sharing" && (
              <Button
                className="stop-live"
                onClick={() => void vm.stopScreenShare()}
              >
                {vm.game ? "Parar transmissão" : "Parar compartilhamento"}
              </Button>
            )}
            <Button variant="ghost" onClick={() => vm.dialog.current?.close()}>
              {vm.active ? (
                "Sair da chamada"
              ) : (
                <X aria-label="Fechar" size={20} />
              )}
            </Button>
          </div>
        </div>
        {!vm.active && (
          <div className="call-intro">
            <fieldset className="call-modes">
              <legend className="sr-only">Modo de chamada</legend>
              {(
                [
                  ["screen", "Compartilhamento de tela", MonitorUp],
                  ["game", "Transmissões de jogos (Go Live)", Gamepad2],
                  ["video", "Chamadas de vídeo", Video],
                ] as const
              ).map(([key, label, Icon]) => (
                <label key={key}>
                  <input
                    type="radio"
                    className="sr-only"
                    name="call-mode"
                    checked={vm.choice === key}
                    onChange={() => vm.choose(key)}
                  />
                  <Icon size={22} aria-hidden="true" />
                  <span>{label}</span>
                  {vm.choice === key && <Check size={18} aria-hidden="true" />}
                </label>
              ))}
            </fieldset>
            <p>
              Até quatro pessoas por canal. Você entra com câmera e microfone
              desligados.
            </p>
            <p>
              A conexão direta pode revelar seu endereço IP aos participantes.
            </p>
            <Button className="join-call" onClick={vm.enter}>
              Entrar na chamada
            </Button>
          </div>
        )}
        {vm.direct && (
          <div className="call-controls">
            <Button
              disabled={vm.busy}
              variant="ghost"
              aria-pressed={vm.media.audio}
              onClick={() => void vm.toggle("audio")}
            >
              {vm.media.audio ? <Mic size={18} /> : <MicOff size={18} />}{" "}
              {vm.media.audio ? "Desligar microfone" : "Ligar microfone"}
            </Button>
            <Button
              disabled={vm.busy}
              variant="ghost"
              aria-pressed={vm.media.video}
              onClick={() => void vm.toggle("video")}
            >
              {vm.media.video ? <Video size={18} /> : <VideoOff size={18} />}{" "}
              {vm.media.video ? "Desligar câmera" : "Ligar câmera"}
            </Button>
            <span>
              {vm.media.peers
                ? `${vm.media.peers + 1} na sala`
                : "Aguardando participantes"}
            </span>
          </div>
        )}
        {vm.ready && vm.consent.phase === "awaiting_consent" && (
          <div
            className="consent-banner"
            role="alertdialog"
            aria-labelledby="screen-consent-title"
          >
            <h3 id="screen-consent-title">
              {vm.game
                ? "Transmitir jogo ao vivo"
                : "Confirmar compartilhamento de tela"}
            </h3>
            <p>
              {vm.game && "Escolha a janela do jogo no navegador. "}
              {vm.direct && "O áudio do sistema não será transmitido. "}
              {vm.direct &&
                vm.media.video &&
                "A câmera voltará a aparecer quando você parar. "}
              A tela ou janela escolhida ficará visível para todos os
              participantes deste canal até você parar o compartilhamento ou
              sair da chamada.
            </p>
            <div className="auth-actions">
              <Button
                disabled={vm.busy}
                onClick={() => void vm.confirmScreenShare()}
              >
                {vm.game
                  ? "Escolher jogo e transmitir"
                  : "Confirmar e compartilhar"}
              </Button>
              <Button
                disabled={vm.busy}
                variant="ghost"
                onClick={vm.cancelScreenShare}
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}
        <p className="call-notice" role="status">
          {vm.notice}
        </p>
        <div hidden={!vm.active} ref={vm.mount} className="call-stage" />
      </dialog>
    </>
  );
}
