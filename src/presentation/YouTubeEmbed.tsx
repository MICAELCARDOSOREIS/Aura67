import { useQuery } from "@tanstack/react-query";
import { PlayCircle } from "lucide-react";
import { formatDuration } from "../domain/music";
import { client } from "../infra/container";
import { lookupYouTube, type MusicTrack } from "../infra/musicSearch";
import { Button } from "./button";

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
  return (
    <aside className="yt-embed" aria-label={"Cartão do YouTube: " + title}>
      <div className="yt-thumb">
        <img
          src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`}
          alt=""
          width={160}
          height={90}
          loading="lazy"
        />
        {duration && <span className="yt-duration">{duration}</span>}
      </div>
      <div className="yt-info">
        <a
          className="yt-title"
          href={`https://youtu.be/${id}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {title}
        </a>
        <p className="yt-channel">{track?.channel?.trim() || "YouTube"}</p>
        <Button
          variant="ghost"
          disabled={pending}
          onClick={() => onQueue(id)}
          aria-label={"Tocar " + title + " para todos no canal"}
        >
          <PlayCircle size={16} />
          Tocar para todos
        </Button>
        {failed && (
          <small role="alert">
            Não foi possível adicionar à fila. Confira a conexão e o limite de
            50 vídeos.
          </small>
        )}
      </div>
    </aside>
  );
}
