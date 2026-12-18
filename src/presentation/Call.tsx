import { useEffect, useRef, useState } from "react";
import {
  Maximize,
  Minimize,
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
import {
  idleMedia,
  type Device,
  type StreamQuality,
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
import { createPortal } from "react-dom";
function useCall(room: string, nickname: string) {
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
    busy,
    media,
    direct: ready && !!session.current?.toggle,
    canSetStreamSettings: ready && !!session.current?.setStreamSettings,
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
export function Call({
  room,
  onLeave,
  sidebar,
  title,
  nickname,
}: {
  sidebar: HTMLElement | null;
  title: string;
  nickname: string;
  room: string;
  onLeave: () => void;
}) {
  const vm = useCall(room, useRef(nickname).current);
  const player = useRef<HTMLDivElement>(null);
  const [fullError, setFullError] = useState(false);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === player.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  async function toggleFull() {
    setFullError(false);
    if (full) await document.exitFullscreen();
    else await player.current?.requestFullscreen();
  }
  return (
    <section
      className="channel-call"
      data-active={vm.active}
      aria-labelledby="call-dialog-title"
    >
      {sidebar &&
        vm.ready &&
        createPortal(
          <>
            <strong>Voz · {title}</strong>
            <div data-speaking={vm.media.speaking}>
              {nickname} {vm.media.screen && <b>AO VIVO</b>}
            </div>
            {vm.media.participants?.map((p) => (
              <div key={p.id} data-speaking={p.speaking}>
                {p.name} {p.live && <b>AO VIVO</b>}
                <input
                  aria-label={"Volume de " + p.name}
                  type="range"
                  defaultValue={100}
                  onChange={(e) => p.volume(+e.target.value / 100)}
                />
              </div>
            ))}
          </>,
          sidebar,
        )}
      <div className="call-player" ref={player}>
        <div className="call-dialog-head">
          <div>
            <p className="eyebrow">Conversa ao vivo</p>
            <h2 id="call-dialog-title">
              {vm.title} · {title}
            </h2>
          </div>
          <div className="conversation-actions">
            {vm.active && document.fullscreenEnabled && (
              <Button
                variant="ghost"
                title={full ? "Sair da tela cheia" : "Tela cheia"}
                aria-label={full ? "Sair da tela cheia" : "Tela cheia"}
                onClick={() =>
                  void toggleFull().catch(() => setFullError(true))
                }
              >
                {full ? <Minimize size={20} /> : <Maximize size={20} />}
              </Button>
            )}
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
            <Button
              variant="ghost"
              onClick={() => {
                if (document.fullscreenElement === player.current)
                  void document.exitFullscreen();
                onLeave();
              }}
            >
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
              Você entra com câmera e microfone desligados. Ative cada um quando
              quiser.
            </p>
            <p>
              O modo direto aceita até quatro pessoas e pode revelar seu
              endereço IP aos participantes.
            </p>
            <Button autoFocus className="join-call" onClick={vm.enter}>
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
                ? `${vm.media.peers} ${vm.media.peers === 1 ? "pessoa" : "pessoas"} na sala`
                : "Aguardando participantes"}
              {vm.media.peers > 0 &&
                ` · ${
                  vm.media.connection === "connected"
                    ? "Conexão ativa"
                    : vm.media.connection === "reconnecting"
                      ? "Reconectando…"
                      : "Conectando…"
                }`}
            </span>
          </div>
        )}
        {vm.canSetStreamSettings && vm.consent.phase === "sharing" && (
          <details className="quality-menu">
            <summary>
              {vm.media.quality} · {vm.media.fps} FPS
            </summary>
            <div className="stream-settings">
              <label>
                Qualidade
                <select
                  aria-label="Qualidade da transmissão"
                  disabled={vm.busy}
                  value={vm.media.quality}
                  onChange={(event) =>
                    void vm.setStreamSettings({
                      quality: event.target.value as StreamQuality,
                      fps: vm.media.fps,
                    })
                  }
                >
                  <option value="480p">480p · econômica</option>
                  <option value="720p">720p · recomendada</option>
                  <option value="1080p">1080p · alta</option>
                </select>
              </label>
              <label>
                FPS
                <select
                  aria-label="FPS da transmissão"
                  disabled={vm.busy}
                  value={vm.media.fps}
                  onChange={(event) =>
                    void vm.setStreamSettings({
                      quality: vm.media.quality,
                      fps: Number(event.target.value) as StreamSettings["fps"],
                    })
                  }
                >
                  <option value={15}>15 FPS</option>
                  <option value={30}>30 FPS</option>
                  <option value={60}>60 FPS</option>
                </select>
              </label>
              <small>Limites máximos; navegador e rede podem reduzir.</small>
            </div>
          </details>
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
              {vm.game
                ? "Se disponível, marque a opção de áudio no seletor. Outros sons do sistema podem ser ouvidos. "
                : vm.direct && "O áudio do sistema não será transmitido. "}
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
        {vm.consent.phase === "sharing" && (
          <section className="live-status" aria-live="polite">
            <span className="live-status-dot" aria-hidden="true" />
            <div>
              <strong>{vm.game ? "Jogo ao vivo" : "Tela compartilhada"}</strong>
              <p>
                {vm.media.source
                  ? `Origem: ${vm.media.source}. `
                  : "A origem foi escolhida no seletor do navegador. "}
                Ao vivo para os participantes deste canal.{" "}
                {vm.direct &&
                  (vm.media.gameAudio
                    ? "Áudio do jogo ativo."
                    : "Sem áudio do sistema.")}
              </p>
            </div>
            {vm.media.connection !== "connected" && vm.media.peers > 0 && (
              <span className="live-connection">
                {vm.media.connection === "reconnecting"
                  ? "Reconectando…"
                  : "Conectando…"}
              </span>
            )}
          </section>
        )}
        <p className="call-notice" role="status">
          {fullError ? "Tela cheia indisponível neste navegador." : vm.notice}
        </p>
        <div hidden={!vm.active} ref={vm.mount} className="call-stage" />
      </div>
    </section>
  );
}
