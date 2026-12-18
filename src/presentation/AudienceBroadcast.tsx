import { useEffect, useRef, useState } from "react";
import { Eye, LoaderCircle, Radio, Square, Video } from "lucide-react";
import { Button } from "./button";
import {
  closeWebRtcSession,
  createLiveBroadcast,
  currentLiveUserId,
  findLiveBroadcast,
  heartbeatLiveBroadcast,
  LIVE_BROADCAST_STALE_MS,
  publishLiveBroadcast,
  stopLiveBroadcast,
  streamLiveAvailable,
  watchLiveBroadcast,
  watchLiveBroadcastVideo,
  type LiveBroadcast,
  type WebRtcSession,
} from "../infra/streamLive";

type Phase = "idle" | "confirming" | "starting" | "live" | "watching";
type Intent = "publish" | "watch";

export function AudienceBroadcast({
  room,
  user,
  title,
}: {
  room: string;
  user?: string;
  title: string;
}) {
  const [broadcast, setBroadcast] = useState<LiveBroadcast | null>(null);
  const [authenticatedUser, setAuthenticatedUser] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [intent, setIntent] = useState<Intent>("publish");
  const [notice, setNotice] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const publisher = useRef<{
    uid: string;
    media: MediaStream;
    session: WebRtcSession;
  } | null>(null);
  const viewer = useRef<WebRtcSession | null>(null);
  const capture = useRef<MediaStream | null>(null);
  const pendingUid = useRef<string | null>(null);
  const heartbeat = useRef<number | undefined>(undefined);
  const job = useRef(0);
  const ending = useRef(false);
  const mounted = useRef(true);
  const currentBroadcast = useRef(broadcast);
  currentBroadcast.current = broadcast;
  const actor = user && user !== "local" ? user : authenticatedUser;

  useEffect(() => {
    let active = true;
    void currentLiveUserId().then((id) => {
      if (active) setAuthenticatedUser(id);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    mounted.current = true;
    let observing = true;
    const refresh = async () => {
      try {
        const active = await findLiveBroadcast(room);
        if (!observing) return;
        const age = active
          ? Date.now() - Date.parse(active.heartbeat_at)
          : Infinity;
        setBroadcast(
          active && Number.isFinite(age) && age < LIVE_BROADCAST_STALE_MS
            ? active
            : null,
        );
      } catch {
        if (observing) setNotice("Não foi possível verificar a transmissão.");
      }
    };
    const unwatch = watchLiveBroadcast(room, () => void refresh());
    const timer = window.setInterval(() => void refresh(), 15000);
    void refresh();
    return () => {
      observing = false;
      mounted.current = false;
      window.clearInterval(timer);
      unwatch();
      job.current += 1;
      if (heartbeat.current !== undefined)
        window.clearInterval(heartbeat.current);
      const active = publisher.current;
      const activeViewer = viewer.current;
      const hasPendingInput = pendingUid.current !== null;
      publisher.current = null;
      viewer.current = null;
      capture.current?.getTracks().forEach((track) => track.stop());
      capture.current = null;
      if (video.current) video.current.srcObject = null;
      if (active) {
        void closeWebRtcSession(active.session);
        void stopLiveBroadcast(room).catch(() => {});
      } else if (hasPendingInput) {
        void stopLiveBroadcast(room).catch(() => {});
      }
      if (activeViewer) void closeWebRtcSession(activeViewer);
    };
  }, [room]);

  async function refresh() {
    try {
      const active = await findLiveBroadcast(room);
      if (!mounted.current) return;
      const age = active
        ? Date.now() - Date.parse(active.heartbeat_at)
        : Infinity;
      setBroadcast(
        active && Number.isFinite(age) && age < LIVE_BROADCAST_STALE_MS
          ? active
          : null,
      );
    } catch {
      // A consulta periódica seguinte reconcilia a presença.
    }
  }

  useEffect(() => {
    if (phase === "watching" && !broadcast) void stopWatching();
  }, [phase, broadcast?.input_uid]);

  async function stopBroadcast() {
    if (ending.current) return;
    ending.current = true;
    try {
      job.current += 1;
      if (heartbeat.current !== undefined) {
        window.clearInterval(heartbeat.current);
        heartbeat.current = undefined;
      }
      const active = publisher.current;
      const uid = active?.uid ?? pendingUid.current;
      const shouldStopRemote =
        uid !== null || currentBroadcast.current?.host === actor;
      publisher.current = null;
      pendingUid.current = null;
      capture.current?.getTracks().forEach((track) => track.stop());
      capture.current = null;
      if (video.current) video.current.srcObject = null;
      if (active) await closeWebRtcSession(active.session);
      if (shouldStopRemote) {
        try {
          await stopLiveBroadcast(room);
        } catch {
          if (mounted.current)
            setNotice("Transmissão local encerrada; a limpeza do serviço será repetida ao iniciar outra.");
        }
      }
      if (mounted.current) {
        setPhase("idle");
        setBroadcast(null);
        void refresh();
      }
    } finally {
      ending.current = false;
    }
  }

  async function startBroadcast() {
    const thisJob = ++job.current;
    let media: MediaStream | null = null;
    let uid: string | null = null;
    setPhase("starting");
    setIntent("publish");
    setNotice("");
    try {
      if (!navigator.mediaDevices?.getDisplayMedia)
        throw new Error("Este navegador não permite compartilhar a tela.");
      media = await navigator.mediaDevices.getDisplayMedia({
        audio: true,
        video: { frameRate: { ideal: 30, max: 60 } },
      });
      capture.current = media;
      if (thisJob !== job.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      if (video.current) {
        video.current.muted = true;
        video.current.srcObject = media;
        await video.current.play().catch(() => {});
      }
      const credentials = await createLiveBroadcast(room);
      uid = credentials.uid;
      pendingUid.current = uid;
      if (thisJob !== job.current) {
        media.getTracks().forEach((track) => track.stop());
        await stopLiveBroadcast(room).catch(() => {});
        return;
      }
      const session = await publishLiveBroadcast(credentials.publishUrl, media);
      if (thisJob !== job.current) {
        media.getTracks().forEach((track) => track.stop());
        await closeWebRtcSession(session);
        await stopLiveBroadcast(room).catch(() => {});
        return;
      }
      publisher.current = { uid, media, session };
      pendingUid.current = null;
      setPhase("live");
      media.getTracks().forEach((track) => {
        track.addEventListener("ended", () => void stopBroadcast(), {
          once: true,
        });
      });
      heartbeat.current = window.setInterval(() => {
        void heartbeatLiveBroadcast(room)
          .then(() => void refresh())
          .catch(() => {
            setNotice("Conexão com o serviço perdida. Encerrando a transmissão.");
            void stopBroadcast();
          });
      }, 15000);
      void refresh();
    } catch {
      media?.getTracks().forEach((track) => track.stop());
      capture.current = null;
      if (uid) await stopLiveBroadcast(room).catch(() => {});
      if (thisJob === job.current && mounted.current) {
        setPhase("idle");
        setNotice("Não foi possível iniciar. Confira a conexão e as permissões de tela.");
      }
    }
  }

  async function startWatching() {
    const active = currentBroadcast.current;
    const element = video.current;
    if (!active || !element) return;
    const thisJob = ++job.current;
    setIntent("watch");
    setPhase("starting");
    setNotice("");
    element.muted = false;
    try {
      const session = await watchLiveBroadcastVideo(active.playback_url, element);
      if (thisJob !== job.current) {
        await closeWebRtcSession(session);
        return;
      }
      viewer.current = session;
      setPhase("watching");
    } catch {
      if (thisJob === job.current) {
        setPhase("idle");
        setNotice("Não foi possível abrir agora. Aguarde alguns segundos e tente novamente.");
        element.srcObject = null;
      }
    }
  }

  async function stopWatching() {
    job.current += 1;
    const active = viewer.current;
    viewer.current = null;
    if (video.current) video.current.srcObject = null;
    if (active) await closeWebRtcSession(active);
    if (mounted.current) setPhase("idle");
  }

  if (!streamLiveAvailable || !actor) return null;
  const showVideo = phase !== "idle" && phase !== "confirming";
  const isOwnBroadcast = broadcast?.host === actor;

  return (
    <section
      className="mb-3 rounded-xl border border-line bg-surface-raised p-3"
      aria-label="Transmissão para o canal"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Radio className="flex-none text-[#c5caff]" size={18} aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="m-0 text-sm font-semibold">Transmissão para o canal</h3>
            <p className="m-0 text-xs text-muted">
              {phase === "live"
                ? "Sua tela está ao vivo para quem tem acesso a " + title + "."
                : broadcast
                  ? "Uma transmissão está ao vivo. Assista sem entrar na chamada."
                  : "Permite que mais pessoas assistam sem ocupar vagas da chamada."}
            </p>
          </div>
        </div>
        {phase === "idle" && !broadcast && (
          <Button
            type="button"
            className="min-h-10"
            onClick={() => {
              setNotice("");
              setPhase("confirming");
            }}
          >
            <Video size={17} aria-hidden="true" />
            Transmitir para o canal
          </Button>
        )}
        {phase === "idle" && broadcast && (
          <Button
            type="button"
            className="min-h-10"
            onClick={() => void startWatching()}
          >
            <Eye size={17} aria-hidden="true" />
            Assistir ao vivo
          </Button>
        )}
        {phase === "idle" && broadcast && isOwnBroadcast && (
          <Button
            type="button"
            className="stop-live min-h-10"
            onClick={() => void stopBroadcast()}
          >
            <Square size={15} aria-hidden="true" />
            Encerrar transmissão
          </Button>
        )}
        {phase === "live" && (
          <Button
            type="button"
            className="stop-live min-h-10"
            onClick={() => void stopBroadcast()}
          >
            <Square size={15} aria-hidden="true" />
            Encerrar transmissão
          </Button>
        )}
        {phase === "watching" && (
          <Button
            type="button"
            variant="ghost"
            className="min-h-10"
            onClick={() => void stopWatching()}
          >
            Parar de assistir
          </Button>
        )}
        {phase === "starting" && (
          <span className="inline-flex items-center gap-2 text-sm text-muted" role="status">
            <LoaderCircle className="animate-spin motion-reduce:animate-none" size={17} />
            {intent === "publish" ? "Iniciando…" : "Conectando…"}
          </span>
        )}
      </div>

      {phase === "confirming" && (
        <div
          className="mt-3 rounded-lg border border-accent p-3"
          role="alertdialog"
          aria-labelledby="audience-broadcast-consent"
        >
          <h4 id="audience-broadcast-consent" className="m-0 text-sm font-semibold">
            Confirmar transmissão
          </h4>
          <p className="my-2 text-sm text-muted">
            A janela ou tela escolhida ficará visível para quem tem acesso a este canal.
            O áudio do sistema só será enviado se você permitir no seletor do navegador.
            A transmissão não será gravada pelo Aura67.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => void startBroadcast()}>
              Escolher tela e transmitir
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setPhase("idle")}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {showVideo && (
        <video
          ref={video}
          className="mt-3 aspect-video max-h-[55dvh] w-full rounded-lg bg-black object-contain"
          autoPlay
          controls={phase === "watching"}
          muted={phase !== "watching"}
          playsInline
          aria-label={
            phase === "watching"
              ? "Transmissão ao vivo do canal"
              : "Prévia da tela transmitida"
          }
        />
      )}
      {broadcast && phase === "idle" && isOwnBroadcast && (
        <p className="mt-2 text-xs text-muted">
          Esta transmissão foi iniciada em outra janela. Pare-a pela janela que está publicando.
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
