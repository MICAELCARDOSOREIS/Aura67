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
  title,
  nickname,
  active,
  sharing,
  facecam = false,
  audience,
  viewers,
  direct,
  connectionLevel,
  connectionReason,
  networkWarning,
  onGoLive,
  onWatch,
  onStopLive,
  onLeaveAudience,
}: {
  room: string;
  user?: string;
  title: string;
  nickname: string;
  active: boolean;
  sharing: boolean;
  /** Tela + câmera ao mesmo tempo (facecam sobre a tela). */
  facecam?: boolean;
  audience: boolean;
  viewers: number;
  direct: boolean;
  connectionLevel?: ConnectionQualityLevel;
  connectionReason?: string;
  networkWarning?: string;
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
  const hostName = mine ? "Você" : (broadcast?.host_name ?? "Alguém do canal");
  const duration = broadcast ? formatLiveDuration(broadcast.started_at, now) : "";

  return (
    <section
      className="mb-3 rounded-xl border border-line bg-surface-raised p-3"
      aria-label="Live do canal"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Radio
            className={broadcast ? "flex-none text-[#ff6b6b]" : "flex-none text-[#c5caff]"}
            size={18}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h3 className="m-0 flex flex-wrap items-center gap-2 text-sm font-semibold">
              {broadcast ? (
                <>
                  <span className="rounded bg-[#b02a30] px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
                    Ao vivo
                  </span>
                  {mine
                    ? `Você está compartilhando sua tela em ${title}`
                    : `${hostName} está compartilhando a tela em ${title}`}
                  {duration && (
                    <span className="font-normal text-muted" aria-label={`há ${duration}`}>
                      · {duration}
                    </span>
                  )}
                </>
              ) : (
                "Live do canal"
              )}
            </h3>
            <p className="m-0 text-xs text-muted" role="status">
              {sharing
                ? `${facecam ? "Sua câmera aparece sobre a tela. " : "Ligue a câmera para aparecer sobre a tela. "}${
                    viewers > 0
                      ? `${viewers} ${viewers === 1 ? "pessoa assistindo" : "pessoas assistindo"} agora.`
                      : "Você está ao vivo. Quem entrar assiste sem ocupar vaga da chamada."
                  }`
                : audience
                  ? "Você está assistindo. Seu microfone e sua câmera ficam desligados."
                  : broadcast
                    ? "Assista sem publicar áudio ou vídeo e sem ocupar vaga de participante."
                    : direct
                      ? `Transmita pela chamada do canal, sem custo. Audiência de até ${MESH_AUDIENCE_LIMIT} espectadores no modo direto.`
                      : "Transmita pela chamada do canal, sem custo por espectador."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {active && connectionLevel && (
            <ConnectionQuality compact level={connectionLevel} reason={connectionReason} />
          )}
          {sharing && viewers > 0 && (
            <span className="inline-flex items-center gap-1 text-sm text-muted" aria-label={`${viewers} assistindo`}>
              <Users size={16} aria-hidden="true" /> {viewers}
            </span>
          )}
          {!active && !broadcast && (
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
      </div>
      {broadcast && mine && !sharing && (
        <p className="mb-0 mt-2 text-xs text-muted">
          Esta live foi anunciada em outra janela. Encerre pela janela que está transmitindo.
        </p>
      )}
      {active && networkWarning && (
        <p className="mb-0 mt-2 text-xs text-muted" role="status">
          {networkWarning}
        </p>
      )}
      {notice && (
        <p className="mb-0 mt-2 text-sm text-muted" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
