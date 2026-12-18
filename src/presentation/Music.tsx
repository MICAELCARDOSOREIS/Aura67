import { useState, useMemo, useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Music2 } from "lucide-react";
import { videoId } from "../domain/music";
import { playlist } from "../infra/music";
import { mountPlayer } from "../infra/youtube";
import { Button } from "./button";
function useMusic(room: string, user: string) {
  const repo = useMemo(() => playlist(room), [room]);
  const cache = useQueryClient();
  const key = useMemo(() => ["music", user, room], [room, user]);
  const query = useQuery({
    queryKey: key,
    queryFn: repo.load,
    refetchInterval: user === "local" ? false : 30000,
  });
  const [link, setLink] = useState("");
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { mutate, isPending, isError } = useMutation({
    mutationFn: async (action: string | number) =>
      repo.change(typeof action === "number" ? action : videoId(action)),
    onSuccess: (_, action) => {
      if (typeof action === "string") setLink("");
      void cache.invalidateQueries({ queryKey: key });
    },
  });
  useEffect(
    () =>
      repo.watch(() => {
        void cache.invalidateQueries({ queryKey: key });
      }),
    [repo, cache, key],
  );
  const { started, revision = 0, videos = [] } = query.data ?? {};
  const first = videos[0];
  useEffect(() => {
    setFailed(false);
    if (first && started && ref.current)
      return mountPlayer(
        ref.current,
        first,
        started,
        () => mutate(revision),
        () => setFailed(true),
      );
  }, [first, started, revision, mutate]);
  return {
    ref,
    link,
    setLink,
    isPending,
    isError,
    failed,
    add: () => mutate(link),
    skip: () => mutate(revision),
    videos,
    unavailable: query.isError,
    loading: query.isPending,
  };
}
function Queue({ room, user }: { room: string; user: string }) {
  const m = useMusic(room, user);
  return (
    <div className="queue" id={`music-queue-${room}`}>
      <form
        className="queue-form"
        onSubmit={(e) => {
          e.preventDefault();
          m.add();
        }}
      >
        <label htmlFor={`youtube-link-${room}`}>Link do YouTube</label>
        <input
          id={`youtube-link-${room}`}
          placeholder="Cole um link de vídeo"
          type="url"
          required
          readOnly={m.isPending}
          value={m.link}
          onChange={(e) => m.setLink(e.target.value)}
        />
        <Button disabled={m.isPending}>Adicionar</Button>
      </form>
      {m.isError && (
        <p role="alert">Confira o link, a conexão e o limite de 50 vídeos.</p>
      )}
      {m.unavailable && <p role="alert">Fila indisponível.</p>}
      <div ref={m.ref} />
      {m.failed && (
        <p role="alert">Vídeo indisponível. Avance para o próximo.</p>
      )}
      {m.videos.length > 0 && (
        <>
          <Button variant="ghost" disabled={m.isPending} onClick={m.skip}>
            Avançar para todos
          </Button>
          <ol>
            {m.videos.map((v, i) => (
              <li key={i}>
                {i === 0 ? "Agora" : i + 1} · {v}
              </li>
            ))}
          </ol>
        </>
      )}
      {m.loading && (
        <p className="queue-empty" role="status">
          Carregando fila…
        </p>
      )}
      {m.videos.length === 0 && !m.unavailable && !m.loading && (
        <p className="queue-empty">
          A fila está vazia. Adicione um vídeo para começar.
        </p>
      )}
    </div>
  );
}
export function Music(props: { room: string; user: string }) {
  const [open, set] = useState(false);
  return (
    <div className="music">
      <Button
        className="music-toggle"
        variant="ghost"
        aria-expanded={open}
        aria-label={open ? "Fechar fila de música" : "Abrir fila de música"}
        aria-controls={open ? `music-queue-${props.room}` : undefined}
        onClick={() => set(!open)}
      >
        <Music2 size={16} />
        {open ? "Fechar fila" : "Fila de música"}
      </Button>
      {open && <Queue {...props} />}
    </div>
  );
}
