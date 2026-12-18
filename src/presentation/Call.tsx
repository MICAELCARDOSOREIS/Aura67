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
  MonitorOff,
  PhoneOff,
  VideoOff,
  Info,
  LoaderCircle,
} from "lucide-react";
import { Button } from "./button";
import { useCall } from "./useCall";
import type {
  StreamQuality,
  StreamSettings,
} from "../infra/directCall";
import type { ShareMode } from "../domain/call";
import { createPortal } from "react-dom";
import { AudienceBroadcast } from "./AudienceBroadcast";
export function Call({
  room,
  user,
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
  user?: string;
  room: string;
  onLeave: () => void;
  onActiveChange: (active: boolean) => void;
  minimized?: boolean;
  onRestore: () => void;
}) {
  const vm = useCall(room, useRef(nickname).current);
  const player = useRef<HTMLDivElement>(null);
  const leaveButton = useRef<HTMLButtonElement>(null);
  const [fullError, setFullError] = useState(false);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === player.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    if (vm.active) leaveButton.current?.focus();
  }, [vm.active, vm.ready]);
  async function toggleFull() {
    setFullError(false);
    if (full) await document.exitFullscreen();
    else await player.current?.requestFullscreen();
  }
  function leave() {
    if (vm.active && !window.confirm("Sair desta chamada?")) return;
    if (document.fullscreenElement === player.current)
      void document.exitFullscreen();
    onLeave();
  }
  const sharingScreen = vm.media.screen || vm.consent.phase === "sharing";
  const noVideo =
    vm.ready &&
    vm.direct &&
    !vm.media.video &&
    !vm.media.screen &&
    (vm.media.videoPeers ?? 0) === 0;
  return (
    <section
      className={minimized ? "call-miniplayer fixed inset-x-3 bottom-3 z-[40] mx-auto flex max-w-3xl items-center gap-3 rounded-xl border border-line bg-surface-raised p-3 shadow-xl sm:inset-x-auto sm:right-5 sm:w-[min(640px,calc(100vw-40px))]" : `channel-call min-w-0 min-h-0 overflow-auto ${vm.active ? "flex-1 bg-[#08090c]" : "flex-none max-h-[max(55%,calc(100%_-_155px))] bg-surface-raised"}`}
      data-active={vm.active}
      aria-labelledby="call-dialog-title"
    >
      {minimized && (
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="grid size-9 flex-none place-items-center rounded-full bg-[#343650] font-semibold text-[#d1d5ff]" aria-hidden="true">
            {Array.from(nickname)[0]?.toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <strong className="block truncate">Voz · {title}</strong>
            <span className="block text-xs text-muted">Chamada ativa</span>
          </div>
          <Button variant="ghost" className="min-h-12 min-w-12" title={vm.media.audio ? "Desligar microfone" : "Ligar microfone"} aria-label={vm.media.audio ? "Desligar microfone" : "Ligar microfone"} aria-pressed={vm.media.audio} disabled={!vm.ready || vm.busy} onClick={() => void vm.toggle("audio")}>
            {vm.media.audio ? <Mic size={18} /> : <MicOff size={18} />}
          </Button>
          <Button variant="ghost" className="min-h-12 min-w-12" title="Voltar à chamada" aria-label="Voltar à chamada" onClick={onRestore}>
            <Maximize size={18} />
          </Button>
          <Button className="exit-now min-h-12" title="Sair da chamada" aria-label="Sair da chamada" onClick={leave}>
            Sair
          </Button>
        </div>
      )}
      <div className={minimized ? "call-body hidden" : "call-body flex h-full min-h-0 flex-col"} hidden={minimized} aria-hidden={minimized} inert={minimized}>
      {sidebar &&
        vm.ready &&
        createPortal(
          <>
            <strong className="voice-list-title">Voz · {title}</strong>
            <div className="voice-member" data-speaking={vm.media.speaking}>
              <span className="voice-avatar" aria-hidden="true">
                {Array.from(nickname)[0]?.toUpperCase()}
              </span>
              <span className="voice-name">{nickname}</span>
              {vm.media.video && <Video size={15} aria-label="Câmera ligada" />}
              {!vm.media.audio && (
                <MicOff size={15} aria-label="Microfone desligado" />
              )}
              {vm.media.screen && <b>LIVE</b>}
            </div>
            {vm.media.participants?.map((p) => (
              <div className="voice-member" key={p.id} data-speaking={p.speaking}>
                <span className="voice-avatar" aria-hidden="true">
                  {Array.from(p.name)[0]?.toUpperCase()}
                </span>
                <span className="voice-name">{p.name}</span>
                {p.video && <Video size={15} aria-label="Câmera ligada" />}
                {!p.audio && (
                  <MicOff size={15} aria-label="Microfone desligado" />
                )}
                {p.live && <b>LIVE</b>}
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
      <div
        className={`call-player ${vm.active ? "flex min-h-0 w-full flex-1 flex-col gap-1.5 overflow-auto bg-[#08090c] px-3 py-2" : "mx-auto w-full max-w-[960px] px-4 pb-3 pt-2.5"}`}
        data-live={sharingScreen || Boolean(vm.liveParticipant)}
        data-audience={vm.audience}
        ref={player}
      >
        <div className={`call-dialog-head flex flex-none flex-wrap items-center justify-between ${vm.active ? "gap-1.5 border-0 p-0" : "gap-4 border-b border-line pb-2"}`}>
          <div className="min-w-0">
            {!vm.active && (
              <p className="eyebrow m-0 text-xs font-medium text-quiet">Conversa ao vivo</p>
            )}
            <h2 className={`m-0 truncate font-bold tracking-tight ${vm.active ? "text-base" : "mt-0.5 text-lg sm:text-xl"}`} id="call-dialog-title">
              {vm.active ? title : `${vm.title} · ${title}`}
            </h2>
          </div>
          <div className="conversation-actions">
            {vm.active && document.fullscreenEnabled && (
              <Button
                variant="ghost"
                className="min-h-12 min-w-12"
                title={full ? "Sair da tela cheia" : "Tela cheia"}
                aria-label={full ? "Sair da tela cheia" : "Tela cheia"}
                onClick={() =>
                  void toggleFull().catch(() => setFullError(true))
                }
              >
                {full ? <Minimize size={20} /> : <Maximize size={20} />}
              </Button>
            )}
            {vm.ready && !vm.audience && vm.consent.phase === "idle" && (
              <Button
                disabled={vm.busy}
                variant="ghost"
                className="min-h-12"
                onClick={() => vm.askScreenShare("game")}
              >
                <Gamepad2 size={18} aria-hidden="true" />
                Entrar ao vivo
              </Button>
            )}
            {!vm.ready && (
              <Button
                variant="ghost"
                className="min-h-12 min-w-12"
                ref={leaveButton}
                onClick={leave}
                aria-label={vm.active ? "Sair da chamada" : "Fechar"}
              >
                {vm.active ? (
                  "Sair da chamada"
                ) : (
                  <X aria-hidden="true" size={20} />
                )}
              </Button>
            )}
          </div>
        </div>
        <AudienceBroadcast
          room={room}
          user={user}
          nickname={nickname}
          active={vm.active}
          sharing={sharingScreen}
          peerName={sharingScreen ? undefined : vm.liveParticipant?.name}
          game={vm.game}
          audience={vm.audience}
          viewers={vm.viewers}
          direct={vm.direct}
          connectionLevel={vm.media.connectionLevel}
          connectionReason={vm.media.connectionReason}
          onGoLive={() => {
            vm.goLive("game");
            onActiveChange(true);
          }}
          onWatch={() => {
            vm.watchLive();
            onActiveChange(true);
          }}
          onStopLive={() => void vm.stopScreenShare()}
          onLeaveAudience={leave}
        />
        {!vm.active && (
          <div className="flex w-full flex-col items-stretch gap-3 py-2.5">
            <fieldset className="m-0 grid w-full grid-cols-1 gap-2 border-0 p-0 sm:grid-cols-3">
              <legend className="col-span-full mb-2 p-0 text-sm font-semibold text-ink">
                Como você quer entrar?
              </legend>
              {(
                [
                  ["screen", "Compartilhar tela", "Mostre uma janela ou monitor.", MonitorUp],
                  ["game", "Transmitir jogo", "Compartilhe a janela do jogo.", Gamepad2],
                  ["video", "Chamada de vídeo", "Converse com câmera opcional.", Video],
                ] as const
              ).map(([key, label, description, Icon]) => (
                <label
                  className={`group relative grid min-h-[84px] cursor-pointer grid-cols-[36px_minmax(0,1fr)_18px] items-start gap-x-2.5 rounded-xl border p-3 text-left transition-colors duration-150 motion-reduce:transition-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#c1c7ff] ${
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
                  <span className={`grid size-9 place-items-center rounded-lg ${vm.choice === key ? "bg-[#4b528d] text-[#d1d5ff]" : "bg-surface-hover text-[#bdc4ff]"}`}>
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
                    <Check className="mt-0.5 text-[#c5caff]" size={18} aria-hidden="true" />
                  ) : (
                    <span className="mt-0.5 size-[18px] rounded-full border border-[#737786]" aria-hidden="true" />
                  )}
                </label>
              ))}
            </fieldset>
            <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-raised px-3 py-2.5 text-xs leading-5 text-muted">
              <Info className="mt-0.5 flex-none text-[#b8beff]" size={16} aria-hidden="true" />
              <p className="m-0">
                Ao entrar, use os controles na barra da chamada para ligar a câmera ou o microfone. Ambos começam desligados. No modo direto, até quatro pessoas publicam mídia e a audiência da live assiste somente-recepção, sem ocupar essas vagas; a conexão pode revelar seu endereço IP.
              </p>
            </div>
            <Button autoFocus className="join-call min-h-12 w-full justify-center rounded-xl text-[15px] font-semibold" onClick={() => {
              vm.enter();
              onActiveChange(true);
            }}>
              Entrar na chamada
            </Button>
          </div>
        )}
        {vm.ready && vm.consent.phase === "awaiting_consent" && (
          <div
            className="consent-banner flex flex-none flex-wrap items-center gap-3 rounded-xl border border-accent p-4"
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
              {vm.media.video
                ? "Sua câmera continuará ligada sobre a tela (facecam); você pode desligá-la a qualquer momento sem parar o compartilhamento. "
                : "Você pode ligar a câmera durante o compartilhamento para aparecer sobre a tela (facecam). "}
              A tela ou janela escolhida ficará visível para todos os
              participantes deste canal até você parar o compartilhamento ou
              sair da chamada.
            </p>
            <div className="auth-actions">
              <Button
                className="min-h-12"
                disabled={vm.busy}
                onClick={() => void vm.confirmScreenShare()}
              >
                {vm.game
                  ? "Escolher jogo e transmitir"
                  : "Confirmar e compartilhar"}
              </Button>
              <Button
                className="min-h-12"
                disabled={vm.busy}
                variant="ghost"
                onClick={vm.cancelScreenShare}
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}
        <p
          className="call-notice m-0 flex-none text-sm"
          role="status"
          hidden={!vm.ready || (!fullError && !vm.notice && !vm.media.error)}
        >
          {fullError
            ? "Tela cheia indisponível neste navegador."
            : vm.notice || vm.media.error}
        </p>
        <div
          hidden={!vm.active}
          data-empty={noVideo}
          className="call-stage flex min-h-0 flex-1 items-center justify-center rounded-2xl border-0 bg-black p-2 sm:p-3"
          data-live={sharingScreen || Boolean(vm.liveParticipant)}
          role="region"
          aria-label="Palco da chamada"
          aria-busy={!vm.ready && !vm.connectError}
        >
          {noVideo && (
            <div className="call-stage-empty grid max-h-full justify-items-center gap-3 overflow-auto rounded-2xl bg-[#17181e] px-7 py-5 text-center">
              {[{ id: "self", name: nickname }, ...(vm.media.participants ?? [])].map((participant) => (
                <div className="grid justify-items-center gap-1" key={participant.id}>
                  <span className="grid size-14 place-items-center rounded-full bg-[#4b528d] text-xl font-bold text-white" aria-hidden="true">
                    {Array.from(participant.name)[0]?.toUpperCase()}
                  </span>
                  <strong>{participant.name}</strong>
                  <span className="text-sm text-muted">
                    {vm.notice.includes("Câmera bloqueada") && participant.id === "self" ? "Câmera bloqueada pelo navegador" : "Câmera desligada"}
                  </span>
                </div>
              ))}
            </div>
          )}
          {vm.active && !vm.ready && (
            <div className="flex max-w-md flex-col items-center gap-4 rounded-2xl border border-white/10 bg-[#17181e] px-6 py-8 text-center shadow-xl">
              <span className="grid size-14 place-items-center rounded-2xl bg-[#343650] text-[#c5caff]">
                {vm.connectError ? (
                  <VideoOff size={25} aria-hidden="true" />
                ) : (
                  <LoaderCircle className="animate-spin motion-reduce:animate-none" size={25} aria-hidden="true" />
                )}
              </span>
              <div>
                <h3 className="m-0 text-lg font-semibold text-ink">
                  {vm.connectError ? "Não foi possível conectar" : "Entrando na chamada"}
                </h3>
                <p
                  className={`mb-0 mt-2 text-sm leading-5 ${vm.connectError ? "text-danger" : "text-muted"}`}
                  role={vm.connectError ? "alert" : "status"}
                  aria-live={vm.connectError ? "assertive" : "polite"}
                >
                  {vm.connectError
                    ? vm.notice
                    : "Estamos preparando a sala. Seus controles de áudio e vídeo estarão disponíveis assim que conectar."}
                </p>
              </div>
              {vm.connectError && (
                <Button
                  type="button"
                  className="min-h-12 px-5"
                  onClick={vm.retry}
                >
                  Tentar novamente
                </Button>
              )}
            </div>
          )}
          {/* O SDK controla somente este host vazio; o estado React fica como irmão. */}
          <div
            ref={vm.mount}
            className={vm.ready && !noVideo ? "call-mount grid min-h-0 min-w-0 w-full flex-1 self-stretch" : "call-mount hidden"}
            hidden={!vm.ready || noVideo}
          />
          {vm.ready && !vm.direct && (
            <p
              className="sr-only"
              role="status"
              aria-live="polite"
            >
              {vm.facecam
                ? "Tela e câmera ligadas ao mesmo tempo: sua câmera aparece junto da tela compartilhada."
                : vm.media.video
                  ? "Câmera ligada."
                  : "Câmera desligada. Use o botão de câmera na barra da chamada para transmitir."}
            </p>
          )}
        </div>
        {vm.canSetStreamSettings && !vm.audience && vm.consent.phase === "sharing" && (
          <details className="quality-menu flex-none">
            <summary className="quality-summary flex min-h-12 cursor-pointer items-center px-2">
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
        {vm.ready && (
          <div
            className="call-controls flex flex-none flex-col items-center gap-1.5 pb-1 pt-1.5"
            role="group"
            aria-label="Controles da chamada"
          >
            <div className="call-controls-bar flex flex-wrap items-center justify-center gap-2">
              {!vm.audience && (
                <>
                  <Button
                    disabled={vm.busy || vm.consent.phase === "awaiting_consent"}
                    variant="ghost"
                    className="min-h-12 min-w-12 px-4"
                    aria-pressed={sharingScreen}
                    aria-label={
                      sharingScreen
                        ? "Parar compartilhamento de tela"
                        : "Compartilhar tela"
                    }
                    title={
                      sharingScreen
                        ? "Parar de compartilhar a tela"
                        : "Compartilhar sua tela com o canal"
                    }
                    onClick={() =>
                      sharingScreen
                        ? void vm.stopScreenShare()
                        : vm.askScreenShare("screen")
                    }
                  >
                    {sharingScreen ? (
                      <MonitorOff size={19} aria-hidden="true" />
                    ) : (
                      <MonitorUp size={19} aria-hidden="true" />
                    )}
                    {sharingScreen
                      ? vm.game
                        ? "Transmitindo jogo"
                        : "Tela compartilhada"
                      : "Compartilhar tela"}
                    <span className="call-control-state">
                      {sharingScreen ? "ligada" : "desligada"}
                    </span>
                  </Button>
                  <Button
                    disabled={vm.busy}
                    variant="ghost"
                    className="min-h-12 min-w-12 px-4"
                    aria-pressed={vm.media.video}
                    aria-label={vm.media.video ? "Desligar câmera" : "Ligar câmera"}
                    title={
                      sharingScreen
                        ? "Sua câmera aparece sobre a tela (facecam)"
                        : vm.media.video
                          ? "Desligar câmera"
                          : "Ligar câmera"
                    }
                    onClick={() => void vm.toggle("video")}
                  >
                    {vm.media.video ? (
                      <Video size={19} aria-hidden="true" />
                    ) : (
                      <VideoOff size={19} aria-hidden="true" />
                    )}
                    Câmera
                    <span className="call-control-state">
                      {vm.media.video ? "ligada" : "desligada"}
                    </span>
                  </Button>
                  <Button
                    disabled={vm.busy}
                    variant="ghost"
                    className="min-h-12 min-w-12 px-4"
                    aria-pressed={vm.media.audio}
                    aria-label={
                      vm.media.audio ? "Desligar microfone" : "Ligar microfone"
                    }
                    title={vm.media.audio ? "Desligar microfone" : "Ligar microfone"}
                    onClick={() => void vm.toggle("audio")}
                  >
                    {vm.media.audio ? (
                      <Mic size={19} aria-hidden="true" />
                    ) : (
                      <MicOff size={19} aria-hidden="true" />
                    )}
                    Microfone
                    <span className="call-control-state">
                      {vm.media.audio ? "ligado" : "desligado"}
                    </span>
                  </Button>
                </>
              )}
              <Button
                variant="ghost"
                className="call-leave min-h-12 min-w-12 px-4"
                ref={leaveButton}
                aria-label={vm.audience ? "Sair da audiência" : "Sair da chamada"}
                onClick={leave}
              >
                <PhoneOff size={18} aria-hidden="true" />
                {vm.audience ? "Sair da audiência" : "Sair"}
              </Button>
            </div>
            {!vm.audience && sharingScreen && (
              <p className="call-controls-hint m-0 text-center text-xs text-muted" role="status">
                {vm.facecam
                  ? "Sua câmera está sobre a tela: arraste o vídeo pequeno para mover ou toque nele para alternar o canto."
                  : "Ligue a câmera para aparecer sobre a tela (facecam)."}
                {vm.direct &&
                  (vm.media.gameAudio
                    ? " Áudio do jogo ativo."
                    : " Sem áudio do sistema.")}
              </p>
            )}
            <span className="call-controls-status text-center text-sm text-muted">
              {vm.audience
                ? "Você está assistindo: seu microfone e sua câmera ficam desligados."
                : vm.media.peers
                  ? `${vm.media.peers} ${vm.media.peers === 1 ? "pessoa" : "pessoas"} na sala`
                  : "Aguardando participantes"}
              {!vm.audience &&
                vm.media.peers > 0 &&
                ` · ${
                  vm.media.connection === "connected"
                    ? "Conexão ativa"
                    : vm.media.connection === "reconnecting"
                      ? "Reconectando…"
                      : "Conectando…"
                }`}
            </span>
            {vm.media.networkWarning && (
              <span className="call-controls-warning text-center text-xs text-muted" role="status">
                {vm.media.networkWarning}
              </span>
            )}
          </div>
        )}
      </div>
      </div>
    </section>
  );
}
