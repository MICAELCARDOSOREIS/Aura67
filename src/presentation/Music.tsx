import { Music2, Search, X } from "lucide-react";
import { Button } from "./button";
import { useCurrentMusic, useMusic } from "./useMusic";
import { useTrackMeta, useTracksMeta } from "./YouTubeEmbed";
function TrackTitles({ videos }: { videos: string[] }) {
  const metas = useTracksMeta(videos.slice(0, 10));
  const byId = new Map((metas.data ?? []).map((track) => [track.id, track]));
  return (
    <ol>
      {videos.map((v, i) => (
        <li key={v + i}>
          <span>
            {i === 0 ? "Agora" : i + 1} · {byId.get(v)?.title?.trim() || (metas.isPending ? "Carregando título…" : "Vídeo do YouTube")}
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
  onClose,
}: {
  room: string;
  user: string;
  open: boolean;
  onClose: () => void;
}) {
  const m = useMusic(room, user);
  const current = useTrackMeta(m.videos[0] ?? "");
  const dockTitle =
    current.data?.[0]?.title?.trim() ||
    (current.isPending ? "Carregando título…" : "Vídeo do YouTube");
  return (
    <>
      <div
        className="queue music-queue fixed inset-y-0 right-0 z-[30] flex max-h-dvh w-[min(360px,32vw)] flex-col overflow-y-auto overscroll-contain border-l border-line bg-surface-raised p-[18px] max-[1100px]:inset-x-0 max-[1100px]:top-auto max-[1100px]:bottom-0 max-[1100px]:w-full max-[1100px]:max-h-[min(54dvh,430px)] max-[1100px]:rounded-t-2xl max-[1100px]:rounded-b-none max-[1100px]:px-4 max-[1100px]:pt-3 max-[1100px]:pb-[max(16px,env(safe-area-inset-bottom))] max-[1100px]:shadow-[0_-12px_36px_rgb(0_0_0_/_34%)]"
        id={`music-queue-${room}`}
        data-open={open}
        aria-hidden={!open}
        inert={!open}
      >
        <header className="music-queue-heading flex flex-none items-center justify-between gap-2 border-b border-line pb-2">
          <h2>Fila de música</h2>
          <Button
            variant="ghost"
            aria-label="Fechar fila de música"
            title="Fechar fila de música"
            onClick={onClose}
          >
            <X size={18} />
          </Button>
        </header>
        <section
          className="music-player mb-3.5 flex-none rounded-[10px] border border-line bg-surface-raised p-2.5"
          aria-label="Música tocando"
          hidden={!m.playing}
        >
          <span className="music-dock-title">
            Tocando para todos · {dockTitle}
          </span>
          <div ref={m.ref} />
        </section>
        {user !== "local" && (
          <form
            className="queue-form mt-3 flex flex-wrap items-end gap-2"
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
            <Button disabled={m.searching}>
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
        {m.searching && (
          <p className="music-search-status" role="status">
            Buscando músicas…
          </p>
        )}
        {m.searchSuccess && !m.searching && m.results.length === 0 && (
          <p className="music-search-status" role="status">
            Nenhum resultado para “{m.term.trim()}”. Tente outro artista ou título.
          </p>
        )}
        {m.results.length > 0 && (
          <ul className="search-results" aria-label="Resultados do YouTube">
            {m.results.map((item) => (
              <li key={item.id}>
                <img src={item.thumbnail} alt="" loading="lazy" />
                <div className="music-result-copy">
                  <strong title={item.title}>{item.title}</strong>
                  <span>{item.channel}</span>
                </div>
                <Button
                  variant="ghost"
                  disabled={m.isPending}
                  onClick={() => m.addId(item.id)}
                  aria-label={`Adicionar ${item.title} à fila`}
                >
                  Adicionar
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="queue-form mt-3 flex flex-wrap items-end gap-2"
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
          <Button variant="ghost" disabled={m.isPending}>Adicionar link</Button>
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
  user,
  open,
  toggle,
}: {
  room: string;
  user: string;
  open: boolean;
  toggle: () => void;
}) {
  const current = useCurrentMusic(room, user);
  const track = useTrackMeta(current.id ?? "");
  const title = track.data?.[0]?.title?.trim() || "";
  const displayTitle = title || (track.isPending ? "Carregando faixa…" : "Música tocando");
  return (
    <>
      {current.id && (
        <span
          className="now-playing"
          role="status"
          aria-label={title ? `Tocando agora: ${title}` : displayTitle}
          title={title ? `Tocando agora: ${title}` : displayTitle}
        >
          <Music2 size={14} aria-hidden="true" />
          <span className="now-playing-label">TOCANDO</span>
          <span className="now-playing-title">{displayTitle}</span>
        </span>
      )}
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
    </>
  );
}
export function MusicQueue({
  room,
  user,
  open,
  onClose,
}: {
  room: string;
  user: string;
  open: boolean;
  onClose: () => void;
}) {
  return <Queue room={room} user={user} open={open} onClose={onClose} />;
}
