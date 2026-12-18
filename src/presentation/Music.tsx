import { Music2, Search } from "lucide-react";
import { Button } from "./button";
import { useMusic } from "./useMusic";
import { useTrackMeta, useTracksMeta, trackTitle } from "./YouTubeEmbed";
function TrackTitles({ videos }: { videos: string[] }) {
  const metas = useTracksMeta(videos.slice(0, 10));
  const byId = new Map((metas.data ?? []).map((track) => [track.id, track]));
  return (
    <ol>
      {videos.map((v, i) => (
        <li key={v + i}>
          <span>
            {i === 0 ? "Agora" : i + 1} · {trackTitle(byId.get(v), v)}
          </span>
        </li>
      ))}
    </ol>
  );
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
  const current = useTrackMeta(m.videos[0] ?? "");
  const dockTitle = trackTitle(current.data?.[0], m.videos[0] ?? "");
  return (
    <>
      <div
        className="music-dock"
        hidden={!m.playing}
        aria-label="Música tocando"
      >
        <span className="music-dock-title">
          Tocando para todos · {dockTitle}
        </span>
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
            <label htmlFor={`youtube-search-${room}`}>
              Pesquisar no YouTube
            </label>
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
            <TrackTitles videos={m.videos} />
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
