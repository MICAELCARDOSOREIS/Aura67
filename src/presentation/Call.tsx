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
  PhoneOff,
  VideoOff,
  Info,
} from "lucide-react";
import { Button } from "./button";
import {
  Avatar,
  Badge,
  ConfirmDialog,
  ErrorState,
  Field,
  IconButton,
  Notice,
  Select,
  Spinner,
  cx,
  focusRing,
} from "./ui";
import { useCall } from "./useCall";
import type {
  Device,
  StreamQuality,
  StreamSettings,
} from "../infra/directCall";
import type { ShareMode } from "../domain/call";
import { createPortal } from "react-dom";
export function Call({
  room,
  onLeave,
  onActiveChange,
  sidebar,
  title,
  nickname,
  minimized = false,
  onRestore,
}: {
  sidebar: HTMLElement | null;
  title: string;
  nickname: string;
  room: string;
  onLeave: () => void;
  onActiveChange: (active: boolean) => void;
  minimized?: boolean;
  onRestore: () => void;
}) {
  const vm = useCall(room, useRef(nickname).current);
  // Um tile por participante: sozinho e sem vídeo/tela no modo direto, o
  // cartão React é o tile e o mount fica oculto (era o tile duplicado:
  // cartão React + placeholder da direct-grid). No RTK o mount é a UI do
  // SDK (tiles + controles), então nunca é ocultado por este estado.
  const soloSemVideo =
    vm.ready &&
    vm.direct &&
    vm.media.peers === 0 &&
    !vm.media.video &&
    !vm.media.screen;
  const sharing = vm.consent.phase === "sharing";
  const player = useRef<HTMLDivElement>(null);
  const leaveButton = useRef<HTMLButtonElement>(null);
  const [fullError, setFullError] = useState(false);
  const [full, setFull] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const showNotice =
    vm.ready &&
    (fullError || vm.notice || vm.media.error) &&
    !(soloSemVideo && vm.notice.includes("Câmera bloqueada"));
  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === player.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    if (vm.active) leaveButton.current?.focus();
  }, [vm.active]);
  async function toggleFull() {
    setFullError(false);
    if (full) await document.exitFullscreen();
    else await player.current?.requestFullscreen();
  }
  function doLeave() {
    setConfirmLeave(false);
    if (document.fullscreenElement === player.current)
      void document.exitFullscreen();
    onLeave();
  }
  function leave() {
    if (vm.active) setConfirmLeave(true);
    else doLeave();
  }
  return (
    <section
      className={
        minimized
          ? "call-miniplayer fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-[40] mx-auto flex items-center gap-2.5 rounded-3xl border border-line bg-elevated/95 p-2.5 shadow-[var(--shadow-modal)] backdrop-blur sm:inset-x-auto sm:right-5 sm:w-[min(480px,calc(100vw-40px))]"
          : `channel-call flex min-w-0 min-h-0 flex-col overflow-auto ${vm.active ? "flex-1 bg-[#08090c]" : "flex-none max-h-[max(55%,calc(100%_-_155px))] bg-surface-raised"}`
      }
      data-active={vm.active}
      aria-label={minimized ? `Voz · ${title}` : undefined}
      aria-labelledby={minimized ? undefined : "call-dialog-title"}
    >
      {minimized && (
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar
            name={nickname}
            size="md"
            speaking={vm.media.speaking}
            decorative
          />
          <div className="min-w-0 flex-1">
            <strong className="block truncate">Voz · {title}</strong>
            <span className="mt-0.5 flex items-center gap-2 text-xs text-quiet">
              <Badge tone="success" pulse>
                Chamada ativa
              </Badge>
              {vm.media.peers > 0 && `${vm.media.peers + 1} na sala`}
            </span>
          </div>
          <IconButton
            variant={vm.media.audio ? "primary" : "subtle"}
            className="size-11 rounded-full"
            label={vm.media.audio ? "Desligar microfone" : "Ligar microfone"}
            aria-pressed={vm.media.audio}
            disabled={!vm.ready || vm.busy}
            onClick={() => void vm.toggle("audio")}
          >
            {vm.media.audio ? (
              <Mic size={19} aria-hidden="true" />
            ) : (
              <MicOff size={19} aria-hidden="true" />
            )}
          </IconButton>
          {vm.direct && (
            <IconButton
              variant={vm.media.video ? "primary" : "subtle"}
              className="size-11 rounded-full"
              label={vm.media.video ? "Desligar câmera" : "Ligar câmera"}
              aria-pressed={vm.media.video}
              disabled={!vm.ready || vm.busy}
              onClick={() => void vm.toggle("video")}
            >
              {vm.media.video ? (
                <Video size={19} aria-hidden="true" />
              ) : (
                <VideoOff size={19} aria-hidden="true" />
              )}
            </IconButton>
          )}
          <IconButton
            variant="subtle"
            className="rounded-full"
            label="Voltar à chamada"
            onClick={onRestore}
          >
            <Maximize size={19} aria-hidden="true" />
          </IconButton>
          <IconButton
            variant="danger"
            className="exit-now size-11 rounded-full"
            label="Sair da chamada"
            onClick={leave}
          >
            <PhoneOff size={19} aria-hidden="true" />
          </IconButton>
        </div>
      )}
      <div
        hidden={minimized}
        aria-hidden={minimized}
        inert={minimized}
        className={
          minimized
            ? "hidden"
            : vm.active
              ? "flex min-h-0 min-w-0 flex-1 flex-col"
              : "min-w-0"
        }
      >
        {sidebar &&
          vm.ready &&
          createPortal(
            <div
              className="grid gap-1 px-2 pb-2"
              aria-label={"Participantes de Voz · " + title}
            >
              <strong className="px-1.5 pb-1 pt-2 text-xs font-bold uppercase tracking-[0.05em] text-faint">
                Voz · {title}
              </strong>
              <div
                data-speaking={vm.media.speaking}
                className="flex min-h-11 items-center gap-2.5 rounded-xl px-1.5 text-sm font-medium text-ink data-[speaking=true]:bg-hover"
              >
                <Avatar
                  name={nickname}
                  size="sm"
                  speaking={vm.media.speaking}
                  decorative
                />
                <span className="min-w-0 flex-1 truncate">{nickname}</span>
                {vm.media.screen && (
                  <Badge tone="live" pulse>
                    AO VIVO
                  </Badge>
                )}
              </div>
              {vm.media.participants?.map((p) => (
                <div
                  key={p.id}
                  data-speaking={p.speaking}
                  className="grid gap-0.5 rounded-xl px-1.5 py-1 text-sm text-muted data-[speaking=true]:bg-hover"
                >
                  <span className="flex min-h-9 items-center gap-2.5">
                    <Avatar
                      name={p.name}
                      size="sm"
                      speaking={p.speaking}
                      decorative
                    />
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    {p.live && (
                      <Badge tone="live" pulse>
                        AO VIVO
                      </Badge>
                    )}
                  </span>
                  <input
                    aria-label={"Volume de " + p.name}
                    type="range"
                    min={0}
                    max={100}
                    defaultValue={100}
                    className={cx(
                      "min-h-11 w-full accent-[#57c8e8]",
                      focusRing,
                    )}
                    onChange={(e) => p.volume(+e.target.value / 100)}
                  />
                </div>
              ))}
            </div>,
            sidebar,
          )}
        <div
          className={`call-player ${vm.active ? "flex min-h-0 w-full flex-1 flex-col gap-1.5 overflow-y-auto bg-[#08090c] px-3 py-2" : "mx-auto w-full max-w-[960px] px-4 pb-3 pt-2.5"}`}
          ref={player}
        >
          <div
            className={`call-dialog-head flex flex-nowrap items-center justify-between gap-2 ${vm.active ? "border-0 p-0" : "border-b border-line pb-2"}`}
          >
            <div className="min-w-0">
              <p className="eyebrow m-0 hidden text-xs font-medium text-quiet">
                Conversa ao vivo
              </p>
              <h2
                className={`m-0 truncate font-bold tracking-tight ${vm.active ? "text-base sm:text-lg" : "mt-0.5 text-lg sm:text-xl"}`}
                id="call-dialog-title"
              >
                {vm.title} · {title}
              </h2>
            </div>
            <div className="conversation-actions flex flex-none flex-nowrap items-center gap-1.5">
              {vm.active && vm.media.peers > 0 && (
                <span
                  role="status"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-elevated px-2.5 text-xs whitespace-nowrap text-muted"
                >
                  <span
                    aria-hidden="true"
                    className={`size-2 flex-none rounded-full ${vm.media.connection === "connected" ? "bg-green" : vm.media.connection === "reconnecting" ? "bg-[#f5b544] motion-safe:animate-pulse" : "bg-faint"}`}
                  />
                  {`${vm.media.peers + 1} na sala`}
                  <span className="hidden sm:inline">
                    {`· ${
                      vm.media.connection === "connected"
                        ? "Conexão ativa"
                        : vm.media.connection === "reconnecting"
                          ? "Reconectando…"
                          : "Conectando…"
                    }`}
                  </span>
                </span>
              )}
              {vm.active && document.fullscreenEnabled && (
                <IconButton
                  variant="subtle"
                  className="size-10 rounded-full"
                  label={full ? "Sair da tela cheia" : "Tela cheia"}
                  onClick={() =>
                    void toggleFull().catch(() => setFullError(true))
                  }
                >
                  {full ? (
                    <Minimize size={18} aria-hidden="true" />
                  ) : (
                    <Maximize size={18} aria-hidden="true" />
                  )}
                </IconButton>
              )}
              {!vm.active && (
                <IconButton label="Fechar" ref={leaveButton} onClick={leave}>
                  <X size={20} aria-hidden="true" />
                </IconButton>
              )}
            </div>
          </div>
          {!vm.active && (
            <div className="flex w-full flex-col items-stretch gap-3 py-2.5">
              <fieldset className="m-0 grid w-full grid-cols-1 gap-2 border-0 p-0 sm:grid-cols-3">
                <legend className="col-span-full mb-2 p-0 text-sm font-semibold text-ink">
                  Como você quer entrar?
                </legend>
                {(
                  [
                    [
                      "screen",
                      "Compartilhar tela",
                      "Mostre uma janela ou monitor.",
                      MonitorUp,
                    ],
                    [
                      "game",
                      "Transmitir jogo",
                      "Compartilhe a janela do jogo.",
                      Gamepad2,
                    ],
                    [
                      "video",
                      "Chamada de vídeo",
                      "Converse com câmera opcional.",
                      Video,
                    ],
                  ] as const
                ).map(([key, label, description, Icon]) => (
                  <label
                    className={`group relative grid min-h-[84px] cursor-pointer grid-cols-[36px_minmax(0,1fr)_18px] items-start gap-x-2.5 rounded-xl border p-3 text-left transition-colors duration-150 motion-reduce:transition-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-cyan ${
                      vm.choice === key
                        ? "border-[#626ce6] bg-[#343650] shadow-[inset_0_0_0_1px_#626ce6]"
                        : "border-line bg-canvas/50 [@media(hover:hover)]:hover:border-[#626ce6]/60 [@media(hover:hover)]:hover:bg-surface-hover"
                    }`}
                    key={key}
                  >
                    <input
                      type="radio"
                      className="peer sr-only"
                      name="call-mode"
                      checked={vm.choice === key}
                      onChange={() => vm.choose(key)}
                    />
                    <span
                      className={`grid size-9 place-items-center rounded-lg ${vm.choice === key ? "bg-[#4b528d] text-[#d1d5ff]" : "bg-surface-hover text-[#bdc4ff]"}`}
                    >
                      <Icon size={19} aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold leading-5 text-ink">
                        {label}
                      </span>
                      <span className="mt-1 block text-xs leading-4 text-muted">
                        {description}
                      </span>
                    </span>
                    {vm.choice === key ? (
                      <Check
                        className="mt-0.5 text-[#c5caff]"
                        size={18}
                        aria-hidden="true"
                      />
                    ) : (
                      <span
                        className="mt-0.5 size-[18px] rounded-full border border-[#737786]"
                        aria-hidden="true"
                      />
                    )}
                  </label>
                ))}
              </fieldset>
              <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-raised px-3 py-2.5 text-xs leading-5 text-muted">
                <Info
                  className="mt-0.5 flex-none text-[#b8beff]"
                  size={16}
                  aria-hidden="true"
                />
                <p className="m-0">
                  Ao entrar, use os controles na barra da chamada para ligar a
                  câmera ou o microfone. Ambos começam desligados. O modo direto
                  aceita até quatro pessoas e pode revelar seu endereço IP aos
                  participantes.
                </p>
              </div>
              <Button
                autoFocus
                className="join-call min-h-12 w-full justify-center rounded-2xl text-[15px] font-bold"
                onClick={() => {
                  vm.enter();
                  onActiveChange(true);
                }}
              >
                Entrar na chamada
              </Button>
            </div>
          )}
          {vm.active && (
            <div
              className="call-controls flex flex-none flex-wrap items-center justify-center gap-2.5 py-1"
              role="group"
              aria-label="Controles da chamada"
            >
              {(!vm.ready || vm.direct) && (
                <>
                  <IconButton
                    disabled={!vm.ready || vm.busy}
                    variant={vm.media.audio ? "primary" : "subtle"}
                    className="size-14 rounded-full"
                    label={
                      vm.media.audio
                        ? "Desligar microfone"
                        : "Ligar microfone"
                    }
                    aria-pressed={vm.media.audio}
                    onClick={() => void vm.toggle("audio")}
                  >
                    {vm.media.audio ? (
                      <Mic size={22} aria-hidden="true" />
                    ) : (
                      <MicOff size={22} aria-hidden="true" />
                    )}
                  </IconButton>
                  <IconButton
                    disabled={!vm.ready || vm.busy}
                    variant={vm.media.video ? "primary" : "subtle"}
                    className="size-14 rounded-full"
                    label={
                      vm.media.video ? "Desligar câmera" : "Ligar câmera"
                    }
                    aria-pressed={vm.media.video}
                    onClick={() => void vm.toggle("video")}
                  >
                    {vm.media.video ? (
                      <Video size={22} aria-hidden="true" />
                    ) : (
                      <VideoOff size={22} aria-hidden="true" />
                    )}
                  </IconButton>
                </>
              )}
              <IconButton
                disabled={
                  !vm.ready ||
                  vm.busy ||
                  vm.consent.phase === "awaiting_consent" ||
                  (sharing && vm.game)
                }
                variant={sharing && !vm.game ? "primary" : "subtle"}
                className="size-14 rounded-full"
                label={
                  sharing && !vm.game
                    ? "Parar compartilhamento"
                    : "Compartilhar tela"
                }
                aria-pressed={sharing && !vm.game}
                onClick={() =>
                  sharing
                    ? void vm.stopScreenShare()
                    : vm.askScreenShare("screen")
                }
              >
                <MonitorUp size={22} aria-hidden="true" />
              </IconButton>
              <IconButton
                disabled={
                  !vm.ready ||
                  vm.busy ||
                  vm.consent.phase === "awaiting_consent" ||
                  (sharing && !vm.game)
                }
                variant={sharing && vm.game ? "primary" : "subtle"}
                className="size-14 rounded-full"
                label={
                  sharing && vm.game ? "Parar transmissão" : "Entrar ao vivo"
                }
                aria-pressed={sharing && vm.game}
                onClick={() =>
                  sharing
                    ? void vm.stopScreenShare()
                    : vm.askScreenShare("game")
                }
              >
                <Gamepad2 size={22} aria-hidden="true" />
              </IconButton>
              <IconButton
                variant="danger"
                className="size-14 rounded-full"
                label="Sair da chamada"
                ref={leaveButton}
                onClick={leave}
              >
                <PhoneOff size={22} aria-hidden="true" />
              </IconButton>
            </div>
          )}
          {vm.canSetStreamSettings && vm.consent.phase === "sharing" && (
            <details className="quality-menu group mx-auto w-full max-w-xl flex-none rounded-full border border-line bg-sidebar open:rounded-2xl">
              <summary
                className={cx(
                  "flex min-h-9 cursor-pointer list-none items-center justify-center gap-2 rounded-full px-4 text-xs font-semibold whitespace-nowrap text-muted hover:bg-hover hover:text-white [&::-webkit-details-marker]:hidden",
                  focusRing,
                )}
              >
                Qualidade da transmissão · {vm.media.quality} · {vm.media.fps}{" "}
                FPS
              </summary>
              <div className="stream-settings grid gap-3 border-t border-line p-4 sm:grid-cols-2">
                <Field label="Qualidade">
                  <Select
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
                  </Select>
                </Field>
                <Field label="FPS">
                  <Select
                    aria-label="FPS da transmissão"
                    disabled={vm.busy}
                    value={vm.media.fps}
                    onChange={(event) =>
                      void vm.setStreamSettings({
                        quality: vm.media.quality,
                        fps: Number(
                          event.target.value,
                        ) as StreamSettings["fps"],
                      })
                    }
                  >
                    <option value={15}>15 FPS</option>
                    <option value={30}>30 FPS</option>
                    <option value={60}>60 FPS</option>
                  </Select>
                </Field>
                <small className="text-quiet sm:col-span-2">
                  Limites máximos; navegador e rede podem reduzir.
                </small>
              </div>
            </details>
          )}
          {vm.ready && vm.consent.phase === "awaiting_consent" && (
            <div
              className="consent-banner flex flex-none flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-accent/60 bg-[linear-gradient(140deg,rgb(80_91_213/28%),rgb(87_200_232/10%))] px-4 py-3"
              role="alertdialog"
              aria-labelledby="screen-consent-title"
              aria-describedby="screen-consent-description"
            >
              <div className="min-w-0 flex-1 basis-72">
              <h3 id="screen-consent-title" className="m-0 text-sm font-bold">
                {vm.game
                  ? "Transmitir jogo ao vivo"
                  : "Confirmar compartilhamento de tela"}
              </h3>
              <p
                id="screen-consent-description"
                className="m-0 mt-0.5 text-xs leading-5 text-muted"
              >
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
              </div>
              <div className="auth-actions flex flex-none flex-wrap gap-2">
                <Button
                  disabled={vm.busy}
                  className="rounded-full px-5"
                  onClick={() => void vm.confirmScreenShare()}
                >
                  {vm.game
                    ? "Escolher jogo e transmitir"
                    : "Confirmar e compartilhar"}
                </Button>
                <Button
                  disabled={vm.busy}
                  variant="ghost"
                  className="rounded-full border border-line"
                  onClick={vm.cancelScreenShare}
                >
                  Cancelar
                </Button>
              </div>
            </div>
          )}
          {sharing && (
            <section
              className="live-status mx-auto flex min-h-9 w-full max-w-xl flex-none flex-nowrap items-center gap-2 rounded-full border border-line bg-sidebar px-3 py-1"
              aria-live="polite"
            >
              <Badge tone="live" pulse>
                AO VIVO
              </Badge>
              <p
                className="m-0 min-w-0 flex-1 truncate text-xs text-muted"
                title={
                  vm.media.source
                    ? `Origem: ${vm.media.source}`
                    : "Origem escolhida no seletor do navegador"
                }
              >
                <strong className="text-ink">
                  {vm.game ? "Jogo ao vivo" : "Tela compartilhada"}
                </strong>
                {vm.media.source ? ` · ${vm.media.source}` : ""}
                {vm.direct &&
                  (vm.media.gameAudio
                    ? " · Áudio do jogo ativo"
                    : " · Sem áudio do sistema")}
              </p>
              {vm.media.connection !== "connected" && vm.media.peers > 0 && (
                <Badge
                  tone="warning"
                  pulse
                  className="live-connection normal-case tracking-normal"
                >
                  {vm.media.connection === "reconnecting"
                    ? "Reconectando…"
                    : "Conectando…"}
                </Badge>
              )}
            </section>
          )}
          <div
            className="call-notice mx-auto w-full max-w-xl flex-none"
            hidden={!showNotice}
          >
            <Notice tone={vm.media.error && !fullError ? "error" : "info"}>
              {fullError
                ? "Tela cheia indisponível neste navegador."
                : vm.notice || vm.media.error}
            </Notice>
          </div>
          <div
            hidden={!vm.active}
            className="call-stage flex min-h-[180px] min-w-0 flex-1 rounded-3xl border border-white/5 bg-[radial-gradient(720px_420px_at_50%_0%,rgb(80_91_213/22%),transparent),#08090c] p-2 sm:p-3"
            aria-busy={!vm.ready && !vm.connectError}
          >
            {soloSemVideo && (
                <div className="grid min-h-0 min-w-0 flex-1 place-content-center justify-items-center gap-2.5 rounded-2xl border border-white/10 bg-[radial-gradient(ellipse_at_center,#292b3a_0,#17181e_70%)] px-6 py-6 text-center">
                  <Avatar
                    name={nickname}
                    size="xl"
                    speaking={vm.media.speaking}
                    decorative
                  />
                  <strong className="text-base">{nickname}</strong>
                  <Badge tone="neutral" className="normal-case tracking-normal">
                    {vm.notice.includes("Câmera bloqueada")
                      ? "Câmera bloqueada pelo navegador"
                      : "Câmera desligada"}
                  </Badge>
                  <span className="text-sm text-quiet">
                    Aguardando participantes entrarem na sala.
                  </span>
                </div>
              )}
            {vm.active &&
              !vm.ready &&
              (vm.connectError ? (
                <ErrorState
                  className="m-auto w-full max-w-md"
                  title="Não foi possível conectar"
                  message={vm.notice}
                  onRetry={vm.retry}
                />
              ) : (
                <div className="grid min-h-0 min-w-0 flex-1 place-content-center justify-items-center gap-3 rounded-2xl border border-white/10 bg-elevated px-6 py-8 text-center">
                  <Spinner label="Entrando na chamada" />
                  <h3 className="m-0 text-lg font-bold text-ink">
                    Entrando na chamada
                  </h3>
                  <p className="m-0 text-sm leading-6 text-muted" role="status">
                    Estamos preparando a sala. Seus controles de áudio e vídeo
                    estarão disponíveis assim que conectar.
                  </p>
                  <div
                    aria-hidden="true"
                    className="grid w-full max-w-[260px] gap-2 pt-1"
                  >
                    <span className="block h-3 rounded-full bg-hover motion-safe:animate-pulse" />
                    <span className="mx-auto block h-3 w-2/3 rounded-full bg-hover motion-safe:animate-pulse" />
                  </div>
                </div>
              ))}
            {/* O SDK controla somente este host vazio; o estado React fica como irmão. */}
            <div
              ref={vm.mount}
              className={
                vm.ready && !soloSemVideo
                  ? "call-mount grid min-h-0 min-w-0 flex-1"
                  : "hidden"
              }
              hidden={!vm.ready || soloSemVideo}
            />
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={confirmLeave}
        title="Sair desta chamada?"
        description="Você sairá da sala de voz. Poderá entrar de novo quando quiser."
        confirmLabel="Sair"
        onClose={() => setConfirmLeave(false)}
        onConfirm={doLeave}
      />
    </section>
  );
}
