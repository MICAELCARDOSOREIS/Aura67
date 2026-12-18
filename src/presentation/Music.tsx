import { useEffect, useRef } from "react";
import { ListMusic, Music2, Search, SkipForward, X } from "lucide-react";
import { Button } from "./button";
import { SheetHandle, useSheetDrag } from "./community/sheet";
import { useCurrentMusic, useMusic } from "./useMusic";
import { useTrackMeta, useTracksMeta } from "./YouTubeEmbed";
import {
  Badge,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Input,
  Notice,
  SectionHeader,
  SkeletonRows,
  cx,
} from "./ui";

function TrackTitles({ videos }: { videos: string[] }) {
  const metas = useTracksMeta(videos.slice(0, 10));
  const byId = new Map((metas.data ?? []).map((track) => [track.id, track]));
  return (
    <ol className="m-0 grid list-none gap-1 p-0" aria-label="Vídeos na fila">
      {videos.map((v, i) => (
        <li
          key={v + i}
          className={cx(
            "flex min-h-11 items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-sm max-[640px]:min-h-12",
            i === 0
              ? "bg-accent/25 font-semibold text-white shadow-[inset_2px_0_0_var(--color-cyan)]"
              : "text-muted hover:bg-hover",
          )}
          aria-current={i === 0 ? "true" : undefined}
        >
          {i === 0 ? (
            <Badge tone="live" pulse>
              Agora
            </Badge>
          ) : (
            <span
              aria-hidden="true"
              className="grid size-6 flex-none place-items-center rounded-full bg-elevated text-xs font-bold tabular-nums text-quiet"
            >
              {i + 1}
            </span>
          )}
          <span className="min-w-0 flex-1 truncate max-[640px]:line-clamp-2 max-[640px]:whitespace-normal">
            {i === 0 ? "Agora" : i + 1} ·{" "}
            {byId.get(v)?.title?.trim() ||
              (metas.isPending ? "Carregando título…" : "Vídeo do YouTube")}
          </span>
          {i === 0 && (
            <Music2
              size={16}
              aria-hidden="true"
              className="flex-none text-cyan"
            />
          )}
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
  const closeButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(open);
  const drag = useSheetDrag(onClose);
  // Ao abrir como folha (<= 1100px), o foco entra no painel; ao fechar,
  // volta ao botão que abre a fila. No computador o painel é lateral e
  // não rouba o foco da conversa.
  useEffect(() => {
    const sheet = window.matchMedia("(max-width: 1100px)").matches;
    if (open && !wasOpen.current && sheet) closeButton.current?.focus();
    if (!open && wasOpen.current && sheet) {
      document
        .querySelector<HTMLButtonElement>(
          `[aria-controls="music-queue-${room}"]`,
        )
        ?.focus();
    }
    wasOpen.current = open;
  }, [open, room]);
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      // Com um diálogo modal aberto por cima, o Esc é dele.
      if (event.key === "Escape" && !document.querySelector("dialog[open]"))
        onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  const current = useTrackMeta(m.videos[0] ?? "");
  const dockTitle =
    current.data?.[0]?.title?.trim() ||
    (current.isPending ? "Carregando título…" : "Vídeo do YouTube");
  return (
    <>
      {open && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[29] hidden bg-black/60 max-[1100px]:block"
          onClick={onClose}
        />
      )}
      <div
        data-sheet
        className={cx(
          "queue music-queue fixed inset-y-0 right-0 z-[30] flex max-h-dvh w-[min(380px,34vw)] flex-col gap-3",
          "overflow-y-auto overscroll-contain border-l border-line bg-sidebar p-4 shadow-[var(--shadow-pop)]",
          "motion-safe:transition-transform motion-safe:duration-200",
          open
            ? "translate-x-0 max-[1100px]:translate-y-0"
            : "pointer-events-none translate-x-full max-[1100px]:translate-x-0 max-[1100px]:translate-y-full",
          "max-[1100px]:inset-x-0 max-[1100px]:top-auto max-[1100px]:bottom-0 max-[1100px]:max-h-[min(82dvh,640px)] max-[1100px]:w-full",
          "max-[1100px]:rounded-t-3xl max-[1100px]:border-l-0 max-[1100px]:border-t max-[1100px]:px-4 max-[1100px]:pt-3",
          "max-[1100px]:pb-[max(16px,env(safe-area-inset-bottom))] max-[1100px]:shadow-[0_-12px_36px_rgb(0_0_0/40%)]",
        )}
        id={`music-queue-${room}`}
        data-open={open}
        aria-hidden={!open}
        inert={!open}
        role="complementary"
        aria-label="Fila de música"
      >
        <SheetHandle drag={drag} until="1100" />
        <header className="music-queue-heading flex flex-none items-start justify-between gap-2">
          <SectionHeader
            as="h2"
            icon={ListMusic}
            title="Fila de música"
            description={
              m.videos.length
                ? `${m.videos.length} ${m.videos.length === 1 ? "vídeo" : "vídeos"} para todos no canal`
                : "Vídeos tocados para todos no canal"
            }
          />
          <IconButton
            ref={closeButton}
            label="Fechar fila de música"
            className="max-[640px]:size-12"
            onClick={onClose}
          >
            <X size={19} aria-hidden="true" />
          </IconButton>
        </header>
        <section
          className="music-player flex-none overflow-hidden rounded-2xl border border-line bg-rail p-2.5"
          aria-label="Música tocando"
          hidden={!m.playing}
        >
          <span className="music-dock-title mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
            <Badge tone="live" pulse>
              Ao vivo
            </Badge>
            <span className="min-w-0 truncate">
              Tocando para todos · {dockTitle}
            </span>
          </span>
          <div
            ref={m.ref}
            className="overflow-hidden rounded-xl [&_iframe]:aspect-video [&_iframe]:w-full"
          />
        </section>
        {user !== "local" && (
          <form
            className="queue-form grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              m.search();
            }}
          >
            <Field label="Pesquisar no YouTube">
              <Input
                id={`youtube-search-${room}`}
                className="max-[640px]:min-h-12 max-[640px]:text-base"
                placeholder="Busque por música ou artista"
                enterKeyHint="search"
                aria-describedby={
                  m.searchError ? `youtube-search-error-${room}` : undefined
                }
                maxLength={80}
                required
                readOnly={m.searching}
                value={m.term}
                onChange={(e) => m.setTerm(e.target.value)}
              />
            </Field>
            <Button
              disabled={m.searching}
              className="w-full max-[640px]:min-h-12"
            >
              <Search size={16} aria-hidden="true" />
              Buscar
            </Button>
          </form>
        )}
        {m.searchError && (
          <div id={`youtube-search-error-${room}`}>
            <ErrorState
              title="Não foi possível pesquisar"
              message="Verifique sua conexão e tente de novo. Você também pode colar o link do vídeo abaixo."
              onRetry={m.term.trim() ? () => m.search() : undefined}
            />
          </div>
        )}
        {m.searching && <SkeletonRows rows={3} label="Buscando músicas…" />}
        {m.searchSuccess && !m.searching && m.results.length === 0 && (
          <Notice>
            Nenhum resultado para “{m.term.trim()}”. Tente outro artista ou
            título.
          </Notice>
        )}
        {m.results.length > 0 && (
          <ul
            className="search-results m-0 grid list-none gap-1 p-0"
            aria-label="Resultados do YouTube"
          >
            {m.results.map((item) => (
              <li
                key={item.id}
                className="flex min-h-11 items-center gap-2.5 rounded-2xl border border-transparent p-1.5 motion-safe:transition-colors hover:border-line hover:bg-hover max-[640px]:min-h-16"
              >
                <img
                  src={item.thumbnail}
                  alt=""
                  loading="lazy"
                  className="aspect-video w-[72px] flex-none rounded-lg bg-rail object-cover max-[640px]:w-16"
                />
                <div className="music-result-copy grid min-w-0 flex-1">
                  <strong
                    className="line-clamp-2 break-words text-sm leading-5"
                    title={item.title}
                  >
                    {item.title}
                  </strong>
                  <span className="truncate text-[13px] text-quiet">
                    {item.channel}
                  </span>
                </div>
                <Button
                  variant="subtle"
                  className="flex-none max-[640px]:min-h-12 max-[640px]:px-3"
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
        {m.isError && (
          <div id={`youtube-link-error-${room}`}>
            <Notice tone="error">
              Não foi possível adicionar. Confira se o link é de um vídeo do
              YouTube, sua conexão e o limite de 50 vídeos na fila.
            </Notice>
          </div>
        )}
        {m.unavailable && (
          <ErrorState
            title="Fila indisponível"
            message="Não foi possível carregar a fila agora. Feche e abra de novo em alguns instantes."
          />
        )}
        {m.failed && (
          <Notice tone="warning">
            Vídeo indisponível. Avance para o próximo.
          </Notice>
        )}
        {m.videos.length > 0 && (
          <div className="grid gap-2">
            <Button
              variant="ghost"
              className="sticky bottom-0 z-10 w-full border border-line bg-sidebar shadow-[0_-8px_20px_rgb(0_0_0/35%)] max-[640px]:min-h-12"
              disabled={m.isPending}
              onClick={m.skip}
            >
              <SkipForward size={16} aria-hidden="true" />
              Avançar para todos
            </Button>
            <TrackTitles videos={m.videos} />
          </div>
        )}
        <form
          className="queue-form grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            m.add();
          }}
        >
          <Field
            label="Link do YouTube"
            hint="Cole o link de um vídeo para entrar na fila de todos."
          >
            <Input
              id={`youtube-link-${room}`}
              className="max-[640px]:min-h-12 max-[640px]:text-base"
              placeholder="Cole um link de vídeo"
              inputMode="url"
              aria-describedby={
                m.isError ? `youtube-link-error-${room}` : undefined
              }
              type="url"
              required
              readOnly={m.isPending}
              value={m.link}
              onChange={(e) => m.setLink(e.target.value)}
            />
          </Field>
          <Button
            variant="outline"
            disabled={m.isPending}
            className="w-full max-[640px]:min-h-12"
          >
            Adicionar link
          </Button>
        </form>
        {m.loading && <SkeletonRows rows={3} label="Carregando fila…" />}
        {m.videos.length === 0 && !m.unavailable && !m.loading && (
          <EmptyState
            icon={Music2}
            title="A fila está vazia"
            description="Pesquise uma música ou cole um link do YouTube para começar."
          />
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
  const displayTitle =
    title || (track.isPending ? "Carregando faixa…" : "Música tocando");
  return (
    <>
      {current.id && (
        <span
          className="now-playing inline-flex min-h-11 min-w-0 max-w-[min(320px,60vw)] items-center gap-2 rounded-full border border-line bg-elevated py-1 pl-2 pr-3 text-sm text-muted max-[640px]:max-w-[44vw]"
          role="status"
          aria-label={title ? `Tocando agora: ${title}` : displayTitle}
          title={title ? `Tocando agora: ${title}` : displayTitle}
        >
          <Music2
            size={15}
            aria-hidden="true"
            className="flex-none text-cyan"
          />
          <span className="now-playing-label sr-only">TOCANDO</span>
          <Badge tone="cyan" pulse className="max-[480px]:hidden">
            Tocando
          </Badge>
          <span className="now-playing-title min-w-0 truncate font-medium text-ink">
            {displayTitle}
          </span>
        </span>
      )}
      <Button
        className="music-toggle max-[640px]:min-h-12 max-[640px]:min-w-12"
        variant="ghost"
        aria-expanded={open}
        aria-label={open ? "Fechar fila de música" : "Abrir fila de música"}
        aria-controls={`music-queue-${room}`}
        title="Fila de música"
        onClick={toggle}
      >
        <Music2 size={17} aria-hidden="true" />
        <span className="max-[480px]:hidden">
          {open ? "Fechar fila" : "Fila de música"}
        </span>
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
