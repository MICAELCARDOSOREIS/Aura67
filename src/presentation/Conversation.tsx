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
import { SkeletonChat } from "./loading/SkeletonChat";

const IDEAS = [
  ["Qual foi a melhor parte do seu dia?", "O que vocês estão fazendo hoje?"],
  ["Que música está no repeat?", "Me indiquem um álbum!"],
  ["Quem topa uma partida?", "Qual jogo vocês recomendam?"],
];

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
}) {
  const { query, text, edit, send, submit, change, remove, upload, download } =
    useChat(user, room);
  const music = useMusicQueue(user, room);
  const [panel, setPanel] = useState<"members" | null>(null);
  const { profiles, calling, start } = useContext(Social);
  const showMembers = panel === "members";
  const [copied, setCopied] = useState("");
  const [copyFailed, setCopyFailed] = useState(false);
  const actions = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(""), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (document.querySelector("dialog[open], :popover-open")) return;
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
  }, [panel, musicOpen, toggleMusic]);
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
      const limit = dateFilter === "today" ? start.getTime() : start.getTime() - 6 * 86400000;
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
    <section className="conversation flex min-w-0 min-h-0 flex-1 flex-col" aria-labelledby={`channel-${room}`}>
      <div className="conversation-head relative z-[2] flex h-[50px] flex-none items-center justify-between gap-3 border-b border-line px-4 max-[800px]:gap-1 max-[800px]:px-2">
        <div className="channel-heading flex min-w-0 items-center gap-2">
          <ChannelIcon size={24} aria-hidden="true" />
          <h1 id={`channel-${room}`}>{title}</h1>
        </div>
        <div className="conversation-actions flex items-center gap-0.5" ref={actions}>
          {user !== "local" && callsEnabled && (
            <Button
              variant="ghost"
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
              <Video size={20} />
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
              title="Membros"
              aria-label="Mostrar membros"
              aria-pressed={showMembers}
              onClick={() => {
                if (musicOpen) toggleMusic();
                setPanel(showMembers ? null : "members");
              }}
            >
              <Users size={21} />
            </Button>
          )}
          <label className="channel-search relative ml-2 flex min-w-0 items-center gap-2">
            <input
              className="min-h-8 w-28 min-w-0 rounded-md border border-white/10 bg-input px-2 text-ink transition-[width] placeholder:text-faint focus:w-48 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan max-[800px]:w-20 max-[800px]:focus:w-32"
              type="search"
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
            {!filter && <Search size={16} />}
          </label>
        </div>
      </div>
      <div className="chat-body relative flex min-w-0 min-h-0 flex-1">
        <div className="chat-stream flex min-w-0 min-h-0 flex-1 flex-col">
          {filtering && (
            <div className="search-summary flex flex-wrap items-center gap-2 bg-sidebar px-4 py-1.5 text-sm text-muted" role="status">
              <span>
                {visible?.length === 1
                  ? "1 resultado"
                  : (visible?.length ?? 0) + " resultados"}{" "}
                nas mensagens carregadas
              </span>
              <select
                aria-label="Filtrar por autor"
                className="min-h-8 rounded-md bg-input px-2 text-sm text-ink"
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
              <select
                aria-label="Filtrar por data"
                className="min-h-8 rounded-md bg-input px-2 text-sm text-ink"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as typeof dateFilter)}
              >
                <option value="all">Qualquer data</option>
                <option value="today">Hoje</option>
                <option value="week">Últimos 7 dias</option>
              </select>
              <button
                className="icon-btn"
                aria-label="Limpar busca e filtros"
                title="Limpar busca e filtros"
                onClick={() => {
                  setFilter("");
                  setAuthorFilter("");
                  setDateFilter("all");
                  input.current?.focus();
                }}
              >
                <X size={18} />
              </button>
            </div>
          )}
          <div
            ref={feed}
            className="feed flex min-w-0 min-h-0 flex-1 flex-col gap-0 overflow-y-auto overscroll-contain px-1 pb-6 pt-[18px]"
            role="log"
            aria-label={`Mensagens em ${title}`}
            aria-busy={query.isPending}
            onScroll={handleScroll}
          >
              {query.isPending ? (
                <>
                  <p className="sr-only" role="status">
                    Carregando conversas…
                  </p>
                  <SkeletonChat count={5} />
                </>
              ) : query.isError ? (
                <Button onClick={() => query.refetch()}>
                  Falha na leitura. Tentar novamente
                </Button>
              ) : null}
              {query.isSuccess && filtering && visible?.length === 0 && (
                <p role="status">Nenhuma mensagem encontrada.</p>
              )}
              {query.isSuccess && !filtering && query.data && query.data.length < 100 && (
                <div
                  className={
                    query.data.length ? "welcome" : "welcome empty-channel"
                  }
                >
                  {query.data.length === 0 ? (
                    <Landscape />
                  ) : (
                    <span className="intro-symbol">
                      <ChannelIcon size={48} />
                    </span>
                  )}
                  <h2>{direct ? title : "Boas-vindas a #" + title + "!"}</h2>
                  <p>
                    {direct
                      ? "Este é o início da sua conversa com " + title + "."
                      : "Este é o início do canal #" + title + "."}
                  </p>
                  {query.data.length === 0 && !direct && (onInvite || onCreateChannel) && (
                    <ol className="mx-auto mt-5 grid max-w-md gap-2 text-left" aria-label="Primeiros passos">
                      <li className="onboarding-step">
                        <span aria-hidden="true">1.</span> Convide pessoas para a comunidade
                        {onInvite && (
                          <Button onClick={onInvite}>Convidar</Button>
                        )}
                      </li>
                      <li className="onboarding-step">
                        <span aria-hidden="true">2.</span> Crie canais para cada assunto
                        {onCreateChannel && (
                          <Button variant="ghost" onClick={onCreateChannel}>
                            Novo canal
                          </Button>
                        )}
                      </li>
                      <li className="onboarding-step">
                        <span aria-hidden="true">3.</span> Envie a primeira mensagem aqui embaixo
                      </li>
                    </ol>
                  )}
                  {query.data.length === 0 && (
                    <>
                      {" "}
                      <h3>Comece a conversa</h3>
                      <div className="ideas">
                        {IDEAS[
                          Math.max(
                            0,
                            rooms.findIndex((r) => r === title),
                          )
                        ].map((s, i) => (
                          <Button
                            key={s}
                            variant="ghost"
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
                  )}{" "}
                </div>
              )}
              {query.isSuccess && visible?.map((m, i) => {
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

                return (
                  <Fragment key={m.id}>
                    {newDay && (
                      <div className="day-divider">{dayDividerDate}</div>
                    )}
                    <article
                    className={`message relative flex min-w-0 items-start gap-3 px-4 py-1.5 text-ink transition-colors duration-[120ms] data-[grouped=true]:py-px max-[800px]:px-2.5 max-[800px]:py-2 ${m.author === user ? "message-own" : ""}`}
                      data-grouped={grouped}
                      data-own={m.author === user}
                    >
                      {grouped ? (
                        <time className="short-time" dateTime={m.created}>
                          {time}
                        </time>
                      ) : (
                        <Avatar id={m.author} name={authorName(m.author)} />
                      )}
                      <div className="message-content min-w-0 flex-1 break-words">
                        <div className={grouped ? "sr-only" : "message-meta"}>
                          <strong className="message-author">
                            {authorName(m.author)}
                          </strong>
                          {!grouped && (
                            <time dateTime={m.created}>{time}</time>
                          )}
                        </div>
                        <div className="message-tools absolute right-3.5 top-[-18px] flex rounded-md border border-line bg-surface shadow-sm [@media(hover:none)]:static [@media(hover:none)]:float-right [@media(hover:none)]:ml-1.5 [@media(hover:none)]:border-0 [@media(hover:none)]:bg-transparent [@media(hover:none)]:shadow-none">
                          <button
                            type="button"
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
                            ↩
                          </button>
                          {["👍", "❤️", "😂", "🔥", "🎉", "👀", "🙌", "🥹"].map((emoji) => (
                            <button
                              key={emoji}
                              aria-label={"Reagir " + emoji}
                              aria-pressed={m.reactions?.[user] === emoji}
                              onClick={() => change.mutate({ mid: m.id, emoji })}
                            >
                              {emoji}
                            </button>
                          ))}
                          {m.author === user && (
                            <button
                              type="button"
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
                              ✎
                            </button>
                          )}
                          <button
                            type="button"
                            title="Copiar mensagem"
                            aria-label={
                              copied === m.id
                                ? "Mensagem copiada"
                                : "Copiar mensagem"
                            }
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(
                                  m.body,
                                );
                                setCopied(m.id);
                                setCopyFailed(false);
                              } catch {
                                setCopyFailed(true);
                              }
                            }}
                          >
                            {copied === m.id ? (
                              <Check size={16} />
                            ) : (
                              <Copy size={16} />
                            )}
                          </button>
                          {(m.author === user || canModerate) && (
                            <button
                              type="button"
                              className="message-delete"
                              title="Excluir mensagem"
                              aria-label="Excluir mensagem"
                              disabled={remove.isPending}
                              onClick={() => remove.mutate(m.id)}
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                        <div
                          className={`body message-body ${/^[\p{Extended_Pictographic}\uFE0F\u200D\s]{1,12}$/u.test(m.body.trim()) && /\p{Extended_Pictographic}/u.test(m.body) ? "text-[40px] leading-tight" : ""}`}
                        >
                          {m.body}
                          {m.edited && <small> (editada)</small>}
                        </div>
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
                        {[
                          ...new Set(Object.values(m.reactions ?? {})),
                        ].map((emoji) => {
                          const count = Object.values(
                            m.reactions ?? {},
                          ).filter((e) => e === emoji).length;
                          return (
                            <button
                              key={emoji}
                              aria-pressed={m.reactions?.[user] === emoji}
                              aria-label={`Reagir ${emoji} · ${count}`}
                              onClick={() =>
                                change.mutate({ mid: m.id, emoji })
                              }
                            >
                              {emoji} {count}
                            </button>
                          );
                        })}
                        {change.isError && change.variables.mid === m.id && (
                          <small role="alert">Falha ao alterar mensagem.</small>
                        )}
                        {m.attachments?.map((file) => (
                          <Button
                            key={file.object_key}
                            variant="ghost"
                            disabled={download.isPending}
                            onClick={() => download.mutate(file)}
                          >
                            Baixar {file.filename}
                          </Button>
                        ))}
                      </div>
                    </article>
                  </Fragment>
                );
              })}
          </div>
          {copyFailed && (
            <p role="alert" className="send-state">
              Não foi possível copiar. Selecione o texto da mensagem.
            </p>
          )}
          {remove.isError && (
            <p role="alert" className="send-state">
              Não foi possível excluir a mensagem.
            </p>
          )}
          {unread && !term && (
            <Button
              variant="ghost"
              onClick={() => {
                scrollToBottom();
              }}
            >
              Novas mensagens ↓
            </Button>
          )}
          {send.isPaused ? (
            <p className="send-state" role="status">
              Aguardando conexão para enviar. Mantenha esta aba aberta.
            </p>
          ) : send.isPending ? (
            <p className="send-status" role="status">
              Enviando mensagem…
            </p>
          ) : null}
          {send.isError && (
            <p className="send-state send-state--error" role="alert">
              Envio não confirmado. Revise sua conexão e tente enviar novamente.
            </p>
          )}
          {uploadNotice && (
            <p className="send-state" role="status">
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
          <aside
            className="member-list"
            aria-label={`Membros do canal ${title}`}
          >
            <header>
              <div className="member-heading-copy">
                <h2>Membros</h2>
                <span className="member-count">{members.length}</span>
              </div>
              <button
                aria-label="Fechar membros"
                title="Fechar membros"
                onClick={() => {
                  setPanel(null);
                  actions.current
                    ?.querySelector<HTMLButtonElement>("[aria-pressed]")
                    ?.focus();
                }}
              >
                <X size={17} />
              </button>
            </header>
            <p className="member-caption">Pessoas neste canal</p>
            <ul>
              {members.map((m) => {
                const profile = profiles.find((p) => p.user_id === m.id);
                const presence = visiblePresence(profile, m.id);
                return (
                  <li className="member-card" key={m.id}>
                    <Avatar id={m.id} name={m.name} />
                    <span className="member-identity">
                      <strong>{m.name}</strong>
                      <small>
                        {m.id === user ? "Você · " : ""}
                        {presence}
                      </small>
                    </span>
                  </li>
                );
              })}
            </ul>
          </aside>
        )}
      </div>
    </section>
  );
}
