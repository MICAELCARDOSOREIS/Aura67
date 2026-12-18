import { useState, useMemo, useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Music2, Search } from "lucide-react";
import { videoId } from "../domain/music";
import { playlist } from "../infra/music";
import { searchYouTube, type MusicSearchResult } from "../infra/musicSearch";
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
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<MusicSearchResult[]>([]);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const player = useRef<{
    key: string;
    room: string;
    cleanup: () => void;
  } | null>(null);
  const search = useMutation({
    mutationFn: (q: string) => searchYouTube(q),
    onSuccess: (items) => setResults(items),
  });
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
    if (!first || !started) {
      if (player.current?.room === room) {
        player.current.cleanup();
        player.current = null;
        setPlaying(false);
      }
      return;
    }
    const playerKey = `${room}:${first}:${started}`;
    if (player.current?.key === playerKey || !ref.current) return;
    const start = (
      id: string,
      startedAt: string,
      expectedRevision: number,
    ) => {
      const nextKey = `${room}:${id}:${startedAt}`;
      if (player.current?.key === nextKey || !ref.current) return;
      player.current?.cleanup();
      setFailed(false);
      const cleanup = mountPlayer(ref.current, id, startedAt, () => {
        void repo.change(expectedRevision).then(async () => {
          await cache.invalidateQueries({ queryKey: key });
          const next = await repo.load();
          const nextTrack = next.videos[0];
          if (nextTrack && next.started) {
            start(nextTrack, next.started, next.revision);
          } else {
            player.current?.cleanup();
            player.current = null;
            setPlaying(false);
          }
        }).catch(() => setFailed(true));
      },
      () => setFailed(true),
      );
      player.current = { key: nextKey, room, cleanup };
      setPlaying(true);
    };
    start(first, started, revision);
  }, [first, started, revision, mutate, room]);
  useEffect(
    () => () => {
      player.current?.cleanup();
      player.current = null;
    },
    [],
  );
  return {
    ref,
    playing,
    link,
    setLink,
    term,
    setTerm,
    results,
    searching: search.isPending,
    searchError: search.isError,
    search: () => search.mutate(term),
    isPending,
    isError,
    failed,
    add: () => mutate(link),
    addId: (id: string) => mutate(`https://youtu.be/${id}`),
    skip: () => mutate(revision),
    videos,
    unavailable: query.isError,
    loading: query.isPending,
  };
}
function Queue({
  room,
  user,
  open,
}: {
  room: string;
  user: string;
  open: boolean;
}) {
  const m = useMusic(room, user);
  return (
    <>
      <div
        className="music-dock"
        hidden={!m.playing}
        aria-label="Música tocando"
      >
        <span className="music-dock-title">Música tocando</span>
        <div ref={m.ref} />
      </div>
      <div
        className="queue music-queue"
        id={`music-queue-${room}`}
        data-open={open}
        aria-hidden={!open}
      >
      <h2>Fila de música</h2>
      {user !== "local" && (
        <form
          className="queue-form"
          onSubmit={(e) => {
            e.preventDefault();
            m.search();
          }}
        >
          <label htmlFor={`youtube-search-${room}`}>Pesquisar no YouTube</label>
          <input
            id={`youtube-search-${room}`}
            placeholder="Busque por música ou artista"
            maxLength={80}
            required
            readOnly={m.searching}
            value={m.term}
            onChange={(e) => m.setTerm(e.target.value)}
          />
          <Button variant="ghost" disabled={m.searching}>
            <Search size={15} />
            Buscar
          </Button>
        </form>
      )}
      {m.searchError && (
        <p role="alert">
          Pesquisa indisponível. Verifique a configuração da YouTube Data API.
        </p>
      )}
      {m.results.length > 0 && (
        <ul className="search-results" aria-label="Resultados do YouTube">
          {m.results.map((item) => (
            <li key={item.id}>
              <span>
                <strong>{item.title}</strong> · {item.channel}
              </span>
              <Button
                variant="ghost"
                disabled={m.isPending}
                onClick={() => m.addId(item.id)}
              >
                Adicionar
              </Button>
            </li>
          ))}
        </ul>
      )}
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
    </>
  );
}
export function Music({
  room,
  open,
  toggle,
}: {
  room: string;
  open: boolean;
  toggle: () => void;
}) {
  return (
    <Button
      className="music-toggle"
      variant="ghost"
      aria-expanded={open}
      aria-label={open ? "Fechar fila de música" : "Abrir fila de música"}
      aria-controls={`music-queue-${room}`}
      title="Fila de música"
      onClick={toggle}
    >
      <Music2 size={16} />
      {open ? "Fechar fila" : "Fila de música"}
    </Button>
  );
}

export function MusicQueue({
  room,
  user,
  open,
}: {
  room: string;
  user: string;
  open: boolean;
}) {
  return <Queue room={room} user={user} open={open} />;
}
