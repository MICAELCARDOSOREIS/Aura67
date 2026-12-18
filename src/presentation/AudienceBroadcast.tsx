import { useEffect, useRef, useState } from "react";
import { Eye, Radio, Square, Users, Video } from "lucide-react";
import { Button } from "./button";
import { ConnectionQuality, type ConnectionQualityLevel } from "./ConnectionQuality";
import { formatLiveDuration, MESH_AUDIENCE_LIMIT } from "../domain/live";
import {
  currentLiveUserId,
  findLiveBroadcast,
  heartbeatLivePresence,
  liveAvailable,
  startLivePresence,
  stopLivePresence,
  watchLiveBroadcast,
  type LiveBroadcast,
} from "../infra/streamLive";

/**
 * Banner da live do canal. A mídia usa a própria chamada (RealtimeKit
 * quando configurado, senão WebRTC direto) — sem Cloudflare Stream e sem
 * custo por espectador. Aqui só cuidamos da presença (quem está ao vivo,
 * desde quando) e das ações de entrar ao vivo / assistir / encerrar.
 * Quem assiste entra somente-recepção: não publica áudio nem vídeo e não
 * ocupa vaga de participante.
 */
export function AudienceBroadcast({
  room,
  user,
  nickname,
  active,
  sharing,
  peerName,
  game = false,
  audience,
  viewers,
  direct,
  connectionLevel,
  connectionReason,
  onGoLive,
  onWatch,
  onStopLive,
  onLeaveAudience,
}: {
  room: string;
  user?: string;
  nickname: string;
  active: boolean;
  sharing: boolean;
  /** Participante da chamada compartilhando a tela (sem anúncio de live). */
  peerName?: string;
  /** Compartilhamento próprio é transmissão de jogo. */
  game?: boolean;
  audience: boolean;
  viewers: number;
  direct: boolean;
  connectionLevel?: ConnectionQualityLevel;
  connectionReason?: string;
  onGoLive: () => void;
  onWatch: () => void;
  onStopLive: () => void;
  onLeaveAudience: () => void;
}) {
  const [broadcast, setBroadcast] = useState<LiveBroadcast | null>(null);
  const [authenticatedUser, setAuthenticatedUser] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const actor = user && user !== "local" ? user : authenticatedUser;
  const mine = Boolean(broadcast && actor && broadcast.host === actor);

  useEffect(() => {
    let alive = true;
    void currentLiveUserId().then((id) => {
      if (alive) setAuthenticatedUser(id);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let observing = true;
    const refresh = async () => {
      try {
        const current = await findLiveBroadcast(room);
        if (observing) setBroadcast(current);
      } catch {
        if (observing) setNotice("Não foi possível verificar a live agora.");
      }
    };
    const unwatch = watchLiveBroadcast(room, () => void refresh());
    const timer = window.setInterval(() => void refresh(), 15000);
    void refresh();
    return () => {
      observing = false;
      window.clearInterval(timer);
      unwatch();
    };
  }, [room]);

  // Anfitrião compartilhando = presença anunciada com heartbeat. Parar de
  // compartilhar (ou sair) encerra o anúncio junto.
  const announced = useRef(false);
  useEffect(() => {
    if (!sharing) {
      if (announced.current) {
        announced.current = false;
        void stopLivePresence(room).catch(() => {});
      }
      return;
    }
    let alive = true;
    announced.current = true;
    void startLivePresence(room, nickname)
      .then((row) => {
        if (alive) {
          setBroadcast(row);
          setNotice("");
        }
      })
      .catch(() => {
        if (alive) setNotice("Não foi possível anunciar a live.");
      });
    const timer = window.setInterval(() => {
      void heartbeatLivePresence(room).catch(() =>
        setNotice("Conexão com o anúncio da live perdida. A transmissão continua na chamada."),
      );
    }, 15000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [sharing, room, nickname]);

  useEffect(() => {
    if (!broadcast) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [broadcast?.started_at]);

  if (!liveAvailable || !actor) return null;
  const hostName = mine ? "Você" : (broadcast?.host_name ?? peerName ?? "Alguém do canal");
  const duration = broadcast ? formatLiveDuration(broadcast.started_at, now) : "";
  // Banner único e compacto da live: badge, quem compartilha, duração,
  // audiência, conexão e Encerrar live. Dicas de facecam/áudio ficam numa
  // linha junto aos controles da chamada, sem repetir o título aqui.
  const live = Boolean(broadcast || sharing || peerName);
  const heading = live
    ? `${sharing || mine ? "Você" : hostName} está ${
        game && sharing ? "transmitindo o jogo" : "compartilhando a tela"
      }`
    : "Live do canal";
  const hint =
    broadcast && mine && !sharing
      ? "Esta live foi anunciada em outra janela. Encerre pela janela que está transmitindo."
      : !active && broadcast && !mine
        ? "Assista sem publicar áudio ou vídeo e sem ocupar vaga de participante."
        : !live
          ? direct
            ? `Transmita pela chamada do canal, sem custo. Audiência de até ${MESH_AUDIENCE_LIMIT} espectadores no modo direto.`
            : "Transmita pela chamada do canal, sem custo por espectador."
          : "";

  return (
    <section
      className="live-banner mb-2 flex flex-none flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-surface-raised px-3 py-2"
      aria-label="Live do canal"
      data-live={live}
    >
      <div className="live-banner-main flex min-w-0 flex-1 items-center gap-2">
        <Radio
          className={live ? "flex-none text-[#ff6b6b]" : "flex-none text-[#c5caff]"}
          size={18}
          aria-hidden="true"
        />
        <div className="min-w-0">
          <h3 className="live-banner-title m-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold">
            {live && (
              <span className="live-badge rounded bg-[#b02a30] px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
                Ao vivo
              </span>
            )}
            <span className="min-w-0 truncate">{heading}</span>
            {live && duration && (
              <span className="font-normal text-muted" aria-label={`há ${duration}`}>
                · {duration}
              </span>
            )}
          </h3>
          {hint && (
            <p className="live-banner-hint m-0 text-xs text-muted" role="status">
              {hint}
            </p>
          )}
        </div>
      </div>
      <div className="live-banner-actions flex flex-wrap items-center gap-2">
        {active && connectionLevel && (
          <ConnectionQuality compact level={connectionLevel} reason={connectionReason} />
        )}
        {live && viewers > 0 && (
          <span className="inline-flex items-center gap-1 text-sm text-muted" aria-label={`${viewers} assistindo`}>
            <Users size={16} aria-hidden="true" /> {viewers}
          </span>
        )}
        {!active && !broadcast && !peerName && (
          <Button type="button" className="min-h-12 min-w-12 px-4" onClick={onGoLive}>
            <Video size={17} aria-hidden="true" />
            Entrar ao vivo
          </Button>
        )}
        {!active && broadcast && !mine && (
          <Button type="button" className="min-h-12 min-w-12 px-4" onClick={onWatch}>
            <Eye size={17} aria-hidden="true" />
            Assistir ao vivo
          </Button>
        )}
        {sharing && (
          <Button type="button" className="stop-live min-h-12 min-w-12 px-4" aria-label="Encerrar live e parar de compartilhar a tela" onClick={onStopLive}>
            <Square size={15} aria-hidden="true" />
            Encerrar live
          </Button>
        )}
        {audience && active && (
          <Button type="button" variant="ghost" className="min-h-12 min-w-12 px-4" aria-label="Sair da audiência" onClick={onLeaveAudience}>
            Sair da audiência
          </Button>
        )}
      </div>
      {notice && (
        <p className="m-0 w-full text-sm text-muted" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
