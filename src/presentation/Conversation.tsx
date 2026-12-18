import {
  Fragment,
  useContext,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  Video,
  Hash,
  AtSign,
  Users,
  Search,
  Trash2,
  Copy,
  Check,
  X,
  CircleAlert,
  CornerUpLeft,
  FileDown,
  FileImage,
  FileText,
  Globe,
  LoaderCircle,
  Pencil,
  ChevronLeft,
} from "lucide-react";
import { Social, Avatar } from "./Social";
import { useChat } from "./useChat";
import { useMusicQueue } from "./useMusic";
import { rooms, type Draft } from "../domain/chat";
import { visiblePresence } from "../domain/community";
import { idsFromBody } from "../domain/music";
import { YouTubeEmbed } from "./YouTubeEmbed";
import { Button } from "./button";
import { Music } from "./Music";
import { Landscape } from "./Landscape";
import { callsEnabled } from "./features";
import { Composer } from "./Composer";
import { MobileNavigationContext } from "./Community";
import { SkeletonChat } from "./loading/SkeletonChat";
import { MessageText, firstMessageLink, linkHost } from "./messageText";
import { ShortcutsDialog } from "./ShortcutsDialog";

const IDEAS = [
  ["Qual foi a melhor parte do seu dia?", "O que vocês estão fazendo hoje?"],
  ["Que música está no repeat?", "Me indiquem um álbum!"],
  ["Quem topa uma partida?", "Qual jogo vocês recomendam?"],
];

const QUICK_REACTIONS = ["👍", "❤️", "😂", "🔥", "🎉", "👀", "🙌", "🥹"];

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan";
const HEADER_BUTTON = `min-h-11 min-w-11 rounded-xl text-quiet transition-colors hover:bg-hover hover:text-ink ${FOCUS_RING}`;
// hover:[transform:none]! neutraliza o transform: translateY(-1px) global
// de .message-tools button:hover (states.css): na borda inferior o botão
// saía de baixo do cursor, perdia o hover e voltava, oscilando sem parar.
const TOOL_BUTTON = `grid min-h-11 min-w-11 place-items-center rounded-lg text-base text-quiet transition-colors hover:bg-hover hover:text-ink hover:[transform:none]! ${FOCUS_RING}`;
const PRESENCE_DOT: Record<string, string> = {
  Online: "bg-emerald-400",
  Ausente: "bg-amber-400",
  Ocupado: "bg-red-400",
  Offline: "bg-zinc-500",
};

function attachmentIcon(filename: string) {
  const extension = filename.split(".").at(-1)?.toLowerCase() ?? "";
  if (["png", "jpg", "jpeg", "webp", "gif"].includes(extension)) {
    return FileImage;
  }
  if (extension === "pdf" || extension === "txt") return FileText;
  return FileDown;
}

export function Conversation({
  user,
  room,
  title,
  nickname,
  canModerate,
  members,
  direct,
  musicOpen,
  toggleMusic,
  composerRef,
  onInvite,
  onCreateChannel,
  navigationOpen = false,
  onOpenNavigation,
}: {
  title: string;
  nickname: string;
  user: string;
  room: Draft["room"];
  canModerate: boolean;
  members: { id: string; name: string }[];
  direct: boolean;
  musicOpen: boolean;
  toggleMusic: () => void;
  composerRef?: RefObject<HTMLTextAreaElement | null>;
  onInvite?: () => void;
  onCreateChannel?: () => void;
  navigationOpen?: boolean;
  onOpenNavigation?: (trigger: HTMLElement | null) => void;
}) {
  const { query, text, edit, send, submit, change, remove, upload, download } =
    useChat(user, room);
  const music = useMusicQueue(user, room);
  const [panel, setPanel] = useState<"members" | null>(null);
  const { profiles, calling, start } = useContext(Social);
  const mobileNav = useContext(MobileNavigationContext);
  const openNavigation = onOpenNavigation ?? mobileNav?.openNavigation;
  const navOpen = navigationOpen || (mobileNav?.open ?? false);
  const showMembers = panel === "members";
  const [copied, setCopied] = useState("");
  const [copyFailed, setCopyFailed] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const actions = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(""), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (document.querySelector("dialog[open], :popover-open")) return;
      if ((e.ctrlKey || e.metaKey) && e.shiftKey) {
        const key = e.key.toLowerCase();
        if (key === "f") {
          e.preventDefault();
          searchInput.current?.focus();
          searchInput.current?.select();
          return;
        }
        if (key === "m" && !direct) {
          e.preventDefault();
          if (musicOpen) toggleMusic();
          setPanel(showMembers ? null : "members");
          return;
        }
      }
      if (e.key === "Escape" && musicOpen) {
        toggleMusic();
        actions.current
          ?.querySelector<HTMLButtonElement>(".music-toggle")
          ?.focus();
        return;
      }
      if (e.key === "Escape" && panel) {
        actions.current
          ?.querySelector<HTMLButtonElement>("[aria-pressed]")
          ?.focus();
        setPanel(null);
      }
    }
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  }, [panel, musicOpen, toggleMusic, direct, showMembers]);
  const [filter, setFilter] = useState("");
  const [authorFilter, setAuthorFilter] = useState("");
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "week">("all");
  const term = filter.trim().toLocaleLowerCase("pt-BR");
  const filtering = !!term || !!authorFilter || dateFilter !== "all";
  const visible = query.data?.filter((m) => {
    if (term && !m.body.toLocaleLowerCase("pt-BR").includes(term)) return false;
    if (authorFilter && m.author !== authorFilter) return false;
    if (dateFilter !== "all") {
      const at = new Date(m.created).getTime();
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const limit =
        dateFilter === "today"
          ? start.getTime()
          : start.getTime() - 6 * 86400000;
      if (at < limit) return false;
    }
    return true;
  });
  const authorName = (id: string) =>
    id === user
      ? nickname
      : (members.find((m) => m.id === id)?.name ?? id.slice(0, 8));
  const ChannelIcon = direct ? AtSign : Hash;
  const feed = useRef<HTMLDivElement>(null);
  const localInput = useRef<HTMLTextAreaElement>(null);
  const input = composerRef ?? localInput;
  const last = query.data?.at(-1);
  const shouldStick = useRef(true);
  const [unread, setUnread] = useState(false);
  const uploading = upload.isPending;
  const uploadNotice = download.isError
    ? "Falha ao baixar o anexo."
    : upload.isError
      ? "Falha no envio. Confira o tipo, o limite de 10 MB e a conexão."
      : upload.isSuccess
        ? "Arquivo enviado."
        : "";
  function handleFile(file: File) {
    download.reset();
    upload.mutate(file);
  }
  function clearFilters() {
    setFilter("");
    setAuthorFilter("");
    setDateFilter("all");
    input.current?.focus();
  }
  useEffect(() => {
    const el = feed.current;
    if (!el) return;
    if (shouldStick.current) {
      el.scrollTop = el.scrollHeight;
      setUnread(false);
    } else if (last && !term) {
      setUnread(true);
    }
  }, [last?.id, term]);

  // Região viva: anuncia mensagem nova de outra pessoa sem roubar foco.
  const previousLastId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!last) return;
    const previous = previousLastId.current;
    previousLastId.current = last.id;
    if (previous && previous !== last.id && last.author !== user) {
      setAnnouncement(`Nova mensagem de ${authorName(last.author)}.`);
    }
    // authorName deriva de members/nickname; o gatilho é a mensagem nova.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last?.id, user]);

  function scrollToBottom() {
    if (feed.current) {
      feed.current.scrollTop = feed.current.scrollHeight;
    }
    shouldStick.current = true;
    setUnread(false);
  }

  function handleScroll(event: React.UIEvent<HTMLDivElement>) {
    const el = event.currentTarget;
    shouldStick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
    if (shouldStick.current) setUnread(false);
  }

  return (
    <section
      className="conversation flex min-w-0 min-h-0 flex-1 flex-col"
      aria-labelledby={`channel-${room}`}
    >
      {/* Anúncios para leitores de tela: mensagens novas e cópia. */}
      <p
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {copied ? "Mensagem copiada." : announcement}
      </p>
      <header className="conversation-head relative z-[2] flex min-h-[57px] flex-none items-center justify-between gap-3 border-b border-line bg-surface/60 px-4 backdrop-blur max-[800px]:min-h-14 max-[800px]:gap-1 max-[800px]:px-1.5">
        <div className="channel-heading flex min-w-0 flex-1 items-center gap-2.5 max-[800px]:gap-1">
          {openNavigation && (
            <button
              type="button"
              className={`nav-open-button -ml-0.5 grid size-12 flex-none place-items-center rounded-xl text-ink transition-colors hover:bg-hover active:bg-hover min-[801px]:hidden ${FOCUS_RING}`}
              aria-label="Voltar para a lista de canais"
              title="Canais"
              aria-expanded={navOpen}
              aria-controls="navegacao-comunidade"
              aria-haspopup="dialog"
              onClick={(event) => openNavigation(event.currentTarget)}
            >
              <ChevronLeft size={26} aria-hidden="true" />
            </button>
          )}
          <span className="grid size-9 flex-none place-items-center rounded-xl bg-hover text-quiet max-[800px]:hidden">
            <ChannelIcon size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1
              id={`channel-${room}`}
              className="truncate text-base font-bold leading-5 text-ink"
              title={title}
            >
              {title}
            </h1>
            <p className="truncate text-xs leading-4 text-faint">
              {direct
                ? "Conversa direta"
                : members.length === 1
                  ? "1 membro"
                  : `${members.length} membros`}
            </p>
          </div>
        </div>
        <div
          className="conversation-actions flex flex-none items-center gap-0.5"
          ref={actions}
          role="group"
          aria-label="Ações da conversa"
        >
          {user !== "local" && callsEnabled && (
            <Button
              variant="ghost"
              className={HEADER_BUTTON}
              title="Chamada"
              aria-label="Chamada"
              aria-expanded={calling}
              disabled={calling}
              onClick={() => {
                setPanel(null);
                if (musicOpen) toggleMusic();
                start();
              }}
            >
              <Video size={20} aria-hidden="true" />
            </Button>
          )}
          <Music
            room={room}
            user={user}
            open={musicOpen}
            toggle={() => {
              setPanel(null);
              toggleMusic();
            }}
          />
          {!direct && (
            <Button
              variant="ghost"
              className={`${HEADER_BUTTON} ${showMembers ? "bg-hover text-ink" : ""}`}
              title="Membros (Ctrl+Shift+M)"
              aria-label="Mostrar membros"
              aria-pressed={showMembers}
              aria-keyshortcuts="Control+Shift+m Meta+Shift+m"
              onClick={() => {
                if (musicOpen) toggleMusic();
                setPanel(showMembers ? null : "members");
              }}
            >
              <Users size={21} aria-hidden="true" />
            </Button>
          )}
          <ShortcutsDialog />
          <label className="channel-search relative ml-1.5 flex min-w-0 items-center">
            <span className="sr-only">Buscar nas mensagens carregadas</span>
            <input
              ref={searchInput}
              className={`min-h-11 w-32 min-w-0 rounded-xl border border-white/10 bg-input pl-3 pr-9 text-sm text-ink transition-[width,border-color] duration-200 placeholder:text-faint focus:w-52 focus:border-cyan/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan max-[800px]:min-h-12 max-[800px]:w-12 max-[800px]:pl-2 max-[800px]:text-base max-[800px]:placeholder:text-transparent max-[800px]:focus:w-full max-[800px]:focus:pl-3 max-[800px]:focus:placeholder:text-faint`}
              type="search"
              aria-keyshortcuts="Control+Shift+f Meta+Shift+f"
              title="Buscar nas mensagens (Ctrl+Shift+F)"
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  setFilter("");
                  input.current?.focus();
                }
              }}
              aria-label="Buscar nas mensagens carregadas"
              placeholder="Buscar"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <Search
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute right-3 text-faint"
            />
          </label>
        </div>
      </header>
      <div className="chat-body relative flex min-w-0 min-h-0 flex-1">
        <div className="chat-stream flex min-w-0 min-h-0 flex-1 flex-col">
          {filtering && (
            <div
              className="search-summary flex flex-wrap items-center gap-2 border-b border-line/60 bg-sidebar px-4 py-2 text-sm text-muted max-[800px]:px-2"
              role="search"
              aria-label="Filtros da busca"
            >
              <span role="status" aria-live="polite" className="font-medium">
                {visible?.length === 1
                  ? "1 resultado"
                  : (visible?.length ?? 0) + " resultados"}{" "}
                nas mensagens carregadas
              </span>
              <label className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-none">
                <span className="sr-only">Filtrar por autor</span>
                <select
                  aria-label="Filtrar por autor"
                  className={`min-h-11 w-full min-w-0 max-w-full rounded-xl border border-white/10 bg-input px-2.5 text-sm text-ink max-[800px]:min-h-12 max-[800px]:text-base ${FOCUS_RING}`}
                  value={authorFilter}
                  onChange={(e) => setAuthorFilter(e.target.value)}
                >
                  <option value="">Todos os autores</option>
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-none">
                <span className="sr-only">Filtrar por data</span>
                <select
                  aria-label="Filtrar por data"
                  className={`min-h-11 w-full min-w-0 max-w-full rounded-xl border border-white/10 bg-input px-2.5 text-sm text-ink max-[800px]:min-h-12 max-[800px]:text-base ${FOCUS_RING}`}
                  value={dateFilter}
                  onChange={(e) =>
                    setDateFilter(e.target.value as typeof dateFilter)
                  }
                >
                  <option value="all">Qualquer data</option>
                  <option value="today">Hoje</option>
                  <option value="week">Últimos 7 dias</option>
                </select>
              </label>
              <button
                type="button"
                className={`icon-btn ml-auto grid min-h-11 min-w-11 place-items-center rounded-xl text-quiet transition-colors hover:bg-hover hover:text-ink ${FOCUS_RING}`}
                aria-label="Limpar busca e filtros"
                title="Limpar busca e filtros"
                onClick={clearFilters}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          )}
          <div
            ref={feed}
            className="feed flex min-w-0 min-h-0 flex-1 flex-col gap-0 overflow-x-clip overflow-y-auto overscroll-contain px-1 pb-6 pt-4 [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cyan max-[800px]:px-0 max-[800px]:pb-3 max-[800px]:[scrollbar-gutter:auto]"
            role="log"
            aria-label={`Mensagens em ${title}`}
            aria-busy={query.isPending}
            tabIndex={0}
            onScroll={handleScroll}
          >
            {query.isPending ? (
              <>
                <p className="sr-only" role="status">
                  Carregando conversas…
                </p>
                <div aria-hidden="true" className="px-3">
                  <SkeletonChat count={5} />
                </div>
              </>
            ) : query.isError ? (
              <div
                role="alert"
                className="mx-4 my-6 flex flex-col items-center gap-3 rounded-2xl border border-red-400/40 bg-red-400/10 px-6 py-8 text-center"
              >
                <CircleAlert
                  size={32}
                  className="text-red-300"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-base font-bold text-ink">
                    Não foi possível carregar as mensagens
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    Confira sua conexão e tente de novo.
                  </p>
                </div>
                <Button
                  className={`min-h-11 rounded-xl px-5 ${FOCUS_RING}`}
                  onClick={() => query.refetch()}
                  disabled={query.isFetching}
                >
                  {query.isFetching ? (
                    <>
                      <LoaderCircle
                        size={18}
                        className="animate-spin"
                        aria-hidden="true"
                      />
                      Tentando…
                    </>
                  ) : (
                    "Tentar novamente"
                  )}
                </Button>
              </div>
            ) : null}
            {query.isSuccess && filtering && visible?.length === 0 && (
              <div className="mx-4 my-6 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line px-6 py-10 text-center">
                <span className="grid size-12 place-items-center rounded-full bg-hover text-quiet">
                  <Search size={22} aria-hidden="true" />
                </span>
                <p role="status" className="text-sm font-medium text-muted">
                  Nenhuma mensagem encontrada.
                </p>
                <p className="text-sm text-faint">
                  Tente outro termo ou limpe os filtros de autor e data.
                </p>
                <Button
                  variant="ghost"
                  className={`min-h-11 rounded-xl px-4 ${FOCUS_RING}`}
                  onClick={clearFilters}
                >
                  Limpar busca e filtros
                </Button>
              </div>
            )}
            {query.isSuccess &&
              !filtering &&
              query.data &&
              query.data.length < 100 && (
                <div
                  className={`welcome mx-3 mb-4 max-w-full rounded-3xl border border-line/60 bg-[linear-gradient(160deg,#22242e,var(--color-surface))] px-6 text-center max-[800px]:mx-2 max-[800px]:px-4 sm:mx-4 ${query.data.length ? "py-10 max-[800px]:py-6" : "empty-channel py-6"}`}
                >
                  {query.data.length === 0 ? (
                    <Landscape className="max-w-full min-[801px]:max-w-[360px]" />
                  ) : (
                    <span className="intro-symbol mx-auto grid size-16 place-items-center rounded-full bg-hover text-cyan">
                      <ChannelIcon size={32} aria-hidden="true" />
                    </span>
                  )}
                  <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-ink max-[800px]:text-xl">
                    {direct ? title : "Boas-vindas a #" + title + "!"}
                  </h2>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
                    {direct
                      ? "Este é o início da sua conversa com " + title + "."
                      : "Este é o início do canal #" + title + "."}
                  </p>
                  {query.data.length === 0 &&
                    !direct &&
                    (onInvite || onCreateChannel) && (
                      <ol
                        className="mx-auto mt-6 grid max-w-2xl gap-3 text-left sm:grid-cols-3"
                        aria-label="Primeiros passos"
                      >
                        <li className="onboarding-step flex flex-col gap-2 rounded-2xl border border-line/70 bg-surface/70 p-4">
                          <span
                            aria-hidden="true"
                            className="grid size-7 place-items-center rounded-full bg-cyan/15 text-sm font-bold text-cyan"
                          >
                            1
                          </span>
                          <span className="text-sm font-medium text-ink">
                            Convide pessoas para a comunidade
                          </span>
                          {onInvite && (
                            <Button
                              className={`mt-auto min-h-11 rounded-xl ${FOCUS_RING}`}
                              onClick={onInvite}
                            >
                              Convidar
                            </Button>
                          )}
                        </li>
                        <li className="onboarding-step flex flex-col gap-2 rounded-2xl border border-line/70 bg-surface/70 p-4">
                          <span
                            aria-hidden="true"
                            className="grid size-7 place-items-center rounded-full bg-cyan/15 text-sm font-bold text-cyan"
                          >
                            2
                          </span>
                          <span className="text-sm font-medium text-ink">
                            Crie canais para cada assunto
                          </span>
                          {onCreateChannel && (
                            <Button
                              variant="ghost"
                              className={`mt-auto min-h-11 rounded-xl ${FOCUS_RING}`}
                              onClick={onCreateChannel}
                            >
                              Novo canal
                            </Button>
                          )}
                        </li>
                        <li className="onboarding-step flex flex-col gap-2 rounded-2xl border border-line/70 bg-surface/70 p-4">
                          <span
                            aria-hidden="true"
                            className="grid size-7 place-items-center rounded-full bg-cyan/15 text-sm font-bold text-cyan"
                          >
                            3
                          </span>
                          <span className="text-sm font-medium text-ink">
                            Envie a primeira mensagem aqui embaixo
                          </span>
                        </li>
                      </ol>
                    )}
                  {query.data.length === 0 && (
                    <>
                      <h3 className="mt-7 text-sm font-bold uppercase tracking-wider text-faint">
                        Comece a conversa
                      </h3>
                      <div className="ideas mt-3 flex flex-wrap justify-center gap-2">
                        {IDEAS[
                          Math.min(
                            IDEAS.length - 1,
                            Math.max(
                              0,
                              rooms.findIndex((r) => r === title),
                            ),
                          )
                        ].map((s, i) => (
                          <Button
                            key={s}
                            variant="ghost"
                            className={`min-h-11 rounded-full border border-line bg-surface/70 px-4 text-sm transition-colors hover:border-cyan/50 hover:bg-hover ${FOCUS_RING}`}
                            disabled={send.isPending}
                            onClick={() => {
                              edit(s);
                              input.current?.focus();
                            }}
                          >
                            <span aria-hidden="true">
                              {
                                (title === "jogos"
                                  ? ["🎮", "🕹️"]
                                  : title === "música"
                                    ? ["🎧", "💿"]
                                    : ["👋", "💬"])[i]
                              }
                            </span>
                            {s}
                          </Button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            {query.isSuccess &&
              visible?.map((m, i) => {
                const previous = visible[i - 1];
                const date = new Date(m.created);
                const newDay =
                  !previous ||
                  date.toDateString() !==
                    new Date(previous.created).toDateString();
                const grouped =
                  !term &&
                  !newDay &&
                  previous &&
                  previous.author === m.author &&
                  date.getTime() - Date.parse(previous.created) < 300000;
                const time = date.toLocaleTimeString("pt-BR", {
                  timeStyle: "short",
                });
                const dayDividerDate = date.toLocaleDateString("pt-BR", {
                  dateStyle: "long",
                });
                const previewLink = firstMessageLink(m.body);
                const previewHost = previewLink ? linkHost(previewLink) : "";
                const showLinkPreview =
                  previewLink &&
                  !idsFromBody(m.body).length &&
                  !/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(previewHost);
                const reactionCounts = [
                  ...new Set(Object.values(m.reactions ?? {})),
                ].map((emoji) => ({
                  emoji,
                  count: Object.values(m.reactions ?? {}).filter(
                    (e) => e === emoji,
                  ).length,
                }));

                return (
                  <Fragment key={m.id}>
                    {newDay && (
                      <div
                        className="day-divider mx-4 mb-1 mt-6 flex items-center gap-3 first:mt-0 max-[800px]:mx-2 max-[800px]:gap-2"
                        role="separator"
                        aria-label={dayDividerDate}
                      >
                        <span
                          aria-hidden="true"
                          className="h-px min-w-3 flex-1 bg-line"
                        />
                        <span className="max-w-[calc(100%-2rem)] rounded-full border border-line/70 bg-surface px-3 py-1 text-center text-xs font-semibold capitalize text-quiet">
                          {dayDividerDate}
                        </span>
                        <span
                          aria-hidden="true"
                          className="h-px min-w-3 flex-1 bg-line"
                        />
                      </div>
                    )}
                    <article
                      className={`message group relative flex min-w-0 items-start gap-3 px-4 text-ink transition-colors duration-100 hover:bg-hover/40 focus-within:bg-hover/40 max-[800px]:gap-2.5 max-[800px]:px-2.5 ${
                        grouped ? "py-0.5" : "mt-4 py-1 first:mt-0"
                      } ${m.author === user ? "message-own" : ""}`}
                      data-grouped={grouped}
                      data-own={m.author === user}
                      aria-label={`Mensagem de ${authorName(m.author)} às ${time}`}
                    >
                      {grouped ? (
                        <time
                          className="short-time w-10 flex-none pt-1 text-center text-[11px] tabular-nums text-faint opacity-0 transition-opacity duration-100 group-hover:opacity-100 group-focus-within:opacity-100 max-[800px]:w-9"
                          dateTime={m.created}
                        >
                          {time}
                        </time>
                      ) : (
                        <span className="w-10 flex-none max-[800px]:w-9">
                          <Avatar id={m.author} name={authorName(m.author)} />
                        </span>
                      )}
                      <div className="message-content min-w-0 flex-1 break-words">
                        <div
                          className={
                            grouped
                              ? "sr-only"
                              : "message-meta flex flex-wrap items-baseline gap-x-2"
                          }
                        >
                          <strong className="message-author text-[15px] font-semibold leading-5">
                            {authorName(m.author)}
                          </strong>
                          {!grouped && (
                            <time
                              dateTime={m.created}
                              className="text-xs tabular-nums text-faint"
                            >
                              {time}
                            </time>
                          )}
                        </div>
                        <div
                          role="group"
                          aria-label="Ações da mensagem"
                          className="message-tools absolute right-4 top-[-18px] z-10 flex max-w-[calc(100vw-2rem)] flex-wrap justify-end rounded-xl border border-line bg-surface-raised p-0.5 opacity-0 shadow-[0_10px_30px_#00000066] transition-opacity duration-100 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:static [@media(hover:none)]:border-0 [@media(hover:none)]:bg-transparent [@media(hover:none)]:opacity-100 [@media(hover:none)]:shadow-none"
                        >
                          <button
                            type="button"
                            className={TOOL_BUTTON}
                            title="Responder"
                            aria-label="Responder citando esta mensagem"
                            onClick={() => {
                              edit(
                                "> " +
                                  authorName(m.author) +
                                  ": " +
                                  m.body.replace(/\s+/g, " ").slice(0, 160) +
                                  "\n" +
                                  text,
                              );
                              input.current?.focus();
                            }}
                          >
                            <CornerUpLeft size={17} aria-hidden="true" />
                          </button>
                          {QUICK_REACTIONS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              className={`${TOOL_BUTTON} ${m.reactions?.[user] === emoji ? "bg-cyan/15" : ""}`}
                              aria-label={"Reagir " + emoji}
                              aria-pressed={m.reactions?.[user] === emoji}
                              onClick={() =>
                                change.mutate({ mid: m.id, emoji })
                              }
                            >
                              <span aria-hidden="true">{emoji}</span>
                            </button>
                          ))}
                          {m.author === user && (
                            <button
                              type="button"
                              className={TOOL_BUTTON}
                              title="Editar mensagem"
                              aria-label="Editar mensagem"
                              onClick={() => {
                                const replacement = window.prompt(
                                  "Editar mensagem",
                                  m.body,
                                );
                                if (
                                  replacement?.trim() &&
                                  replacement !== m.body
                                )
                                  change.mutate({
                                    mid: m.id,
                                    replacement,
                                  });
                              }}
                            >
                              <Pencil size={16} aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            className={TOOL_BUTTON}
                            title="Copiar mensagem"
                            aria-label={
                              copied === m.id
                                ? "Mensagem copiada"
                                : "Copiar mensagem"
                            }
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(m.body);
                                setCopied(m.id);
                                setCopyFailed(false);
                              } catch {
                                setCopyFailed(true);
                              }
                            }}
                          >
                            {copied === m.id ? (
                              <Check
                                size={16}
                                className="text-emerald-400"
                                aria-hidden="true"
                              />
                            ) : (
                              <Copy size={16} aria-hidden="true" />
                            )}
                          </button>
                          {(m.author === user || canModerate) && (
                            <button
                              type="button"
                              className={`message-delete ${TOOL_BUTTON} hover:bg-red-400/15 hover:text-red-300`}
                              title="Excluir mensagem"
                              aria-label="Excluir mensagem"
                              disabled={remove.isPending}
                              onClick={() => remove.mutate(m.id)}
                            >
                              <Trash2 size={16} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                        <div
                          className={`body message-body whitespace-pre-wrap text-[15px] leading-6 [overflow-wrap:anywhere] ${/^[\p{Extended_Pictographic}\uFE0F\u200D\s]{1,12}$/u.test(m.body.trim()) && /\p{Extended_Pictographic}/u.test(m.body) ? "text-[40px] leading-tight" : ""}`}
                        >
                          <MessageText
                            text={m.body}
                            mentionNames={[
                              nickname,
                              ...members.map((member) => member.name),
                            ]}
                          />
                          {m.edited && (
                            <small className="ml-1 text-xs text-faint">
                              {" (editada)"}
                            </small>
                          )}
                        </div>
                        {showLinkPreview && previewLink && (
                          <a
                            href={previewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Abrir link de ${previewHost} em nova aba`}
                            className={`mt-2 flex max-w-md items-center gap-3 max-[800px]:max-w-full rounded-xl border border-line border-l-4 border-l-cyan bg-surface px-3.5 py-3 transition-colors hover:bg-hover ${FOCUS_RING}`}
                          >
                            <span className="grid size-10 flex-none place-items-center rounded-lg bg-hover text-cyan">
                              <Globe size={19} aria-hidden="true" />
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-ink">
                                {previewHost}
                              </span>
                              <span className="block truncate text-xs text-faint">
                                {previewLink}
                              </span>
                            </span>
                          </a>
                        )}
                        {idsFromBody(m.body).map((id) => (
                          <YouTubeEmbed
                            key={id}
                            id={id}
                            pending={music.isPending}
                            failed={music.isError}
                            onQueue={(video) => {
                              music.addId(video);
                              if (!musicOpen) toggleMusic();
                            }}
                          />
                        ))}
                        {reactionCounts.length > 0 && (
                          <div
                            className="mt-1.5 flex flex-wrap gap-1.5"
                            role="group"
                            aria-label="Reações"
                          >
                            {reactionCounts.map(({ emoji, count }) => {
                              const mine = m.reactions?.[user] === emoji;
                              return (
                                <button
                                  key={emoji}
                                  type="button"
                                  className={`flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border px-3 text-sm tabular-nums transition-colors max-[800px]:min-h-12 ${FOCUS_RING} ${
                                    mine
                                      ? "border-cyan/70 bg-cyan/15 font-semibold text-ink"
                                      : "border-line bg-surface text-muted hover:border-cyan/40 hover:bg-hover"
                                  }`}
                                  aria-pressed={mine}
                                  aria-label={`Reagir ${emoji} · ${count}`}
                                  onClick={() =>
                                    change.mutate({ mid: m.id, emoji })
                                  }
                                >
                                  <span aria-hidden="true">{emoji}</span>{" "}
                                  {count}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {change.isError && change.variables.mid === m.id && (
                          <small
                            role="alert"
                            className="mt-1 block text-sm text-red-300"
                          >
                            Falha ao alterar mensagem.
                          </small>
                        )}
                        {m.attachments && m.attachments.length > 0 && (
                          <ul
                            className="mt-2 flex max-w-md flex-col gap-2 max-[800px]:max-w-full"
                            aria-label="Anexos"
                          >
                            {m.attachments.map((file) => {
                              const Icon = attachmentIcon(file.filename);
                              const downloading =
                                download.isPending &&
                                download.variables?.object_key ===
                                  file.object_key;
                              return (
                                <li key={file.object_key}>
                                  <button
                                    type="button"
                                    className={`flex min-h-11 w-full items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-left transition-colors hover:border-cyan/40 hover:bg-hover disabled:opacity-60 ${FOCUS_RING}`}
                                    disabled={download.isPending}
                                    aria-label={`Baixar anexo ${file.filename}`}
                                    aria-busy={downloading}
                                    onClick={() => download.mutate(file)}
                                  >
                                    <span className="grid size-10 flex-none place-items-center rounded-lg bg-hover text-cyan">
                                      <Icon size={19} aria-hidden="true" />
                                    </span>
                                    <span className="min-w-0 flex-1">
                                      <span className="block truncate text-sm font-medium text-ink">
                                        {file.filename}
                                      </span>
                                      <span className="block text-xs text-faint">
                                        {downloading
                                          ? "Baixando…"
                                          : "Clique para baixar"}
                                      </span>
                                    </span>
                                    {downloading ? (
                                      <LoaderCircle
                                        size={18}
                                        className="flex-none animate-spin text-quiet"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <FileDown
                                        size={18}
                                        className="flex-none text-quiet"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    </article>
                  </Fragment>
                );
              })}
          </div>
          {copyFailed && (
            <p
              role="alert"
              className="send-state mx-4 mb-2 flex items-center gap-2 rounded-xl border border-red-400/40 bg-red-400/10 px-4 py-2.5 text-sm text-red-200"
            >
              <CircleAlert size={17} className="flex-none" aria-hidden="true" />
              Não foi possível copiar. Selecione o texto da mensagem.
            </p>
          )}
          {remove.isError && (
            <p
              role="alert"
              className="send-state mx-4 mb-2 flex items-center gap-2 rounded-xl border border-red-400/40 bg-red-400/10 px-4 py-2.5 text-sm text-red-200"
            >
              <CircleAlert size={17} className="flex-none" aria-hidden="true" />
              Não foi possível excluir a mensagem.
            </p>
          )}
          {unread && !term && (
            <button
              type="button"
              className={`mx-auto mb-2 flex min-h-11 items-center gap-2 rounded-full bg-cyan px-5 text-sm font-semibold text-[#0b2530] shadow-[0_8px_24px_#00000055] transition-transform hover:scale-[1.03] active:scale-95 ${FOCUS_RING}`}
              onClick={scrollToBottom}
            >
              Novas mensagens
              <span aria-hidden="true">↓</span>
            </button>
          )}
          {send.isPaused ? (
            <p
              className="send-state mx-4 mb-2 rounded-xl border border-amber-300/40 bg-amber-300/10 px-4 py-2.5 text-sm text-amber-200"
              role="status"
            >
              Aguardando conexão para enviar. Mantenha esta aba aberta.
            </p>
          ) : send.isPending ? (
            <p
              className="send-status mx-4 mb-2 flex items-center gap-2 px-1 text-sm text-quiet"
              role="status"
            >
              <LoaderCircle
                size={15}
                className="animate-spin"
                aria-hidden="true"
              />
              Enviando mensagem…
            </p>
          ) : null}
          {send.isError && (
            <p
              className="send-state send-state--error mx-4 mb-2 flex items-center gap-2 rounded-xl border border-red-400/40 bg-red-400/10 px-4 py-2.5 text-sm text-red-200"
              role="alert"
            >
              <CircleAlert size={17} className="flex-none" aria-hidden="true" />
              Envio não confirmado. Revise sua conexão e tente enviar novamente.
            </p>
          )}
          {uploadNotice && (
            <p
              className={`send-state mx-4 mb-2 flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm ${
                upload.isError || download.isError
                  ? "border-red-400/40 bg-red-400/10 text-red-200"
                  : "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
              }`}
              role={upload.isError || download.isError ? "alert" : "status"}
            >
              {upload.isError || download.isError ? (
                <CircleAlert
                  size={17}
                  className="flex-none"
                  aria-hidden="true"
                />
              ) : (
                <Check size={17} className="flex-none" aria-hidden="true" />
              )}
              {uploadNotice}
            </p>
          )}
          <Composer
            user={user}
            room={room}
            direct={direct}
            title={title}
            text={text}
            edit={edit}
            submit={submit}
            sending={send.isPending}
            uploading={uploading}
            onFile={handleFile}
            inputRef={input}
            shouldStick={shouldStick}
            setFilter={setFilter}
          />
        </div>
        {showMembers && !direct && (
          <>
            <button
              type="button"
              className="member-backdrop absolute inset-0 z-10 bg-black/50 min-[801px]:hidden"
              aria-label="Fechar membros"
              tabIndex={-1}
              onClick={() => {
                setPanel(null);
                actions.current
                  ?.querySelector<HTMLButtonElement>("[aria-pressed]")
                  ?.focus();
              }}
            />
            <aside
              className="member-list flex w-60 flex-none flex-col overflow-y-auto overscroll-contain border-l border-line bg-sidebar/70 p-3 max-[800px]:absolute max-[800px]:inset-y-0 max-[800px]:right-0 max-[800px]:z-20 max-[800px]:w-[min(300px,88vw)] max-[800px]:bg-sidebar max-[800px]:pb-[max(12px,env(safe-area-inset-bottom))] max-[800px]:pr-[max(12px,env(safe-area-inset-right))] max-[800px]:shadow-[-16px_0_40px_#00000066]"
              aria-label={`Membros do canal ${title}`}
            >
              <header className="flex items-center justify-between gap-2">
                <div className="member-heading-copy flex items-center gap-2">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-ink">
                    Membros
                  </h2>
                  <span className="member-count rounded-full bg-hover px-2 py-0.5 text-xs font-semibold tabular-nums text-quiet">
                    {members.length}
                  </span>
                </div>
                <button
                  type="button"
                  className={`grid min-h-11 min-w-11 place-items-center rounded-xl text-quiet transition-colors hover:bg-hover hover:text-ink ${FOCUS_RING}`}
                  aria-label="Fechar membros"
                  title="Fechar membros (Esc)"
                  onClick={() => {
                    setPanel(null);
                    actions.current
                      ?.querySelector<HTMLButtonElement>("[aria-pressed]")
                      ?.focus();
                  }}
                >
                  <X size={17} aria-hidden="true" />
                </button>
              </header>
              <p className="member-caption mt-1 text-xs text-faint">
                Pessoas neste canal
              </p>
              {members.length === 0 ? (
                <p
                  role="status"
                  className="mt-6 rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted"
                >
                  Nenhum membro por aqui ainda.
                </p>
              ) : (
                <ul className="mt-3 flex flex-col gap-0.5">
                  {members.map((m) => {
                    const profile = profiles.find((p) => p.user_id === m.id);
                    const presence = visiblePresence(profile, m.id);
                    return (
                      <li
                        className="member-card flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-hover"
                        key={m.id}
                      >
                        <span className="relative flex-none">
                          <Avatar id={m.id} name={m.name} />
                          <span
                            aria-hidden="true"
                            className={`absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-sidebar ${PRESENCE_DOT[presence] ?? PRESENCE_DOT.Offline}`}
                          />
                        </span>
                        <span className="member-identity min-w-0">
                          <strong className="block truncate text-sm font-semibold text-ink">
                            {m.name}
                          </strong>
                          <small className="block truncate text-xs text-faint">
                            {m.id === user ? "Você · " : ""}
                            {presence}
                          </small>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </aside>
          </>
        )}
      </div>
    </section>
  );
}
