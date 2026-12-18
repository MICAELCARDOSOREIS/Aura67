import { useQuery } from "@tanstack/react-query";
import { Play, PlayCircle } from "lucide-react";
import { formatDuration } from "../domain/music";
import { client } from "../infra/container";
import { lookupYouTube, type MusicTrack } from "../infra/musicSearch";
import { Button } from "./button";
import { Badge, Notice, Skeleton, cx, focusRing } from "./ui";

const idPattern = /^[a-zA-Z0-9_-]{11}$/;

export function useTrackMeta(id: string) {
  return useQuery({
    queryKey: ["yt-meta", id],
    enabled: !!client && idPattern.test(id),
    queryFn: () => lookupYouTube([id]),
    staleTime: 60000,
  });
}

export function useTracksMeta(ids: string[]) {
  const joined = ids.join(",");
  return useQuery({
    queryKey: ["yt-meta-batch", joined],
    enabled: !!client && ids.length > 0,
    queryFn: () => lookupYouTube(ids),
    staleTime: 60000,
  });
}

export function trackTitle(track: MusicTrack | undefined, id: string) {
  return track?.title?.trim() ? track.title : id;
}

/** Cartão de vídeo compartilhado na conversa, com fila para todos. */
export function YouTubeEmbed({
  id,
  pending,
  failed,
  onQueue,
}: {
  id: string;
  pending?: boolean;
  failed?: boolean;
  onQueue: (id: string) => void;
}) {
  const meta = useTrackMeta(id);
  const track = meta.data?.[0];
  const title = trackTitle(track, id);
  const duration = track ? formatDuration(track.duration) : "";
  const loadingTitle = meta.isPending && !track;
  return (
    <aside
      className="yt-embed my-2 flex w-[min(440px,100%)] items-stretch gap-3 overflow-hidden rounded-2xl border border-line border-l-4 border-l-accent bg-sidebar p-2.5 shadow-[0_8px_24px_rgb(0_0_0/25%)] max-[420px]:flex-col"
      aria-label={"Cartão do YouTube: " + title}
      aria-busy={loadingTitle}
    >
      <div className="yt-thumb relative aspect-video w-40 flex-none self-start overflow-hidden rounded-xl bg-rail max-[420px]:w-full">
        <img
          src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`}
          alt=""
          width={160}
          height={90}
          loading="lazy"
          className="size-full object-cover"
        />
        <span
          aria-hidden="true"
          className="absolute inset-0 grid place-items-center bg-black/25 text-white"
        >
          <span className="grid size-10 place-items-center rounded-full bg-black/60 ring-1 ring-white/40">
            <Play size={18} className="ml-0.5" />
          </span>
        </span>
        {duration && (
          <span className="yt-duration absolute bottom-1.5 right-1.5 rounded-md bg-black/80 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-white">
            {duration}
          </span>
        )}
      </div>
      <div className="yt-info flex min-w-0 flex-1 flex-col items-start gap-1.5">
        <Badge tone="cyan">YouTube</Badge>
        {loadingTitle ? (
          <span
            role="status"
            aria-label="Carregando título do vídeo"
            className="grid w-full gap-1.5 py-0.5"
          >
            <span className="sr-only">Carregando título do vídeo…</span>
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-3/5" />
          </span>
        ) : (
          <a
            className={cx(
              "yt-title line-clamp-2 rounded-md text-[15px] font-bold leading-5 text-ink underline-offset-2 hover:text-accent-soft hover:underline",
              focusRing,
            )}
            href={`https://youtu.be/${id}`}
            target="_blank"
            rel="noopener noreferrer"
            title={title}
          >
            {title}
          </a>
        )}
        <p className="yt-channel m-0 truncate text-[13px] text-quiet">
          {track?.channel?.trim() || "YouTube"}
        </p>
        <Button
          variant="subtle"
          className="mt-auto"
          disabled={pending}
          onClick={() => onQueue(id)}
          aria-label={"Tocar " + title + " para todos no canal"}
        >
          <PlayCircle size={17} aria-hidden="true" />
          Tocar para todos
        </Button>
        {failed && (
          <Notice tone="error" className="w-full">
            Não foi possível adicionar à fila. Confira a conexão e o limite de
            50 vídeos.
          </Notice>
        )}
      </div>
    </aside>
  );
}
