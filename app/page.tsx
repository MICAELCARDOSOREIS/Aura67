"use client";
import { Landscape } from "../src/presentation/Landscape";
import { Music } from "../src/presentation/Music";
import {Social,Avatar} from "../src/presentation/Social";
import {useContext} from "react";
import { createCache } from "../src/presentation/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Fragment, useState, useEffect, useRef } from "react";
import { motion, MotionConfig } from "motion/react";
import {
  Video,
  SendHorizontal,
  Hash,
  AtSign,
  Users,
  Search,
  Smile,
  PlusCircle,
  Trash2,
  Copy,
  Check,
  X,
} from "lucide-react";
import { useAccount, useChat } from "../src/presentation/useChat";
import { rooms, type Draft } from "../src/domain/chat";
import { Button } from "../src/presentation/button";
import { Community } from "../src/presentation/Community";
import { installGlobalMonitoring } from "../src/infra/telemetry";
const ideas = [
  ["Qual foi a melhor parte do seu dia?", "O que vocês estão fazendo hoje?"],
  ["Que música está no repeat?", "Me indiquem um álbum!"],
  ["Quem topa uma partida?", "Qual jogo vocês recomendam?"],
];
function Conversation({
  user,
  room,
  title,
  nickname,
  canModerate,
  members,
  direct,
  musicOpen,
  toggleMusic,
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
}) {
  const { query, text, edit, send, submit, change, remove, upload, download } = useChat(
    user,
    room,
  );
  const [panel, setPanel] = useState<"members" | null>(null);
  const {calling,start}=useContext(Social);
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
        actions.current?.querySelector<HTMLButtonElement>(".music-toggle")?.focus();
        return;
      }
      if (e.key === "Escape" && panel) {
        actions.current
          ?.querySelector<HTMLButtonElement>(
            "[aria-pressed]",
          )
          ?.focus();
        setPanel(null);
      }
    }
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  }, [panel, musicOpen, toggleMusic]);
  const [filter, setFilter] = useState("");
  const term = filter.trim().toLocaleLowerCase("pt-BR");
  const visible = query.data?.filter((m) =>
    m.body.toLocaleLowerCase("pt-BR").includes(term),
  );
  const authorName = (id: string) =>
    id === user
      ? nickname
      : (members.find((m) => m.id === id)?.name ?? id.slice(0, 8));
  const ChannelIcon = direct ? AtSign : Hash;
  const feed = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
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
  function handleFile(file: File | undefined) {
    if (!file) return;
    download.reset();
    upload.mutate(file);
    if (fileInput.current) fileInput.current.value = "";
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
  return (
    <section className="conversation" aria-labelledby={`channel-${room}`}>
      <div className="conversation-head">
        <div className="channel-heading">
          <ChannelIcon size={24} aria-hidden="true" />
          <h1 id={`channel-${room}`}>{title}</h1>
        </div>
        <div className="conversation-actions" ref={actions}>
          {user !== "local" && process.env.NEXT_PUBLIC_CALLS === "true" && (
            <Button variant="ghost" title="Chamada" aria-label="Chamada"
              aria-expanded={calling} disabled={calling}
              onClick={() => {
                setPanel(null);
                if (musicOpen) toggleMusic();
                start();
              }}>
              <Video size={20} />
            </Button>
          )}
          <Music
            room={room}
            open={musicOpen}
            toggle={() => { setPanel(null); toggleMusic(); }}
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
          <label className="channel-search">
            <input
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
      <div className="chat-body">
        <div className="chat-stream">
          {term && (
            <div className="search-summary" role="status">
              <span>
                {visible?.length === 1
                  ? "1 resultado"
                  : (visible?.length ?? 0) + " resultados"}{" "}
                nas mensagens carregadas
              </span>
              <button
                aria-label="Limpar busca"
                onClick={() => {
                  setFilter("");
                  input.current?.focus();
                }}
              >
                <X size={18} />
              </button>
            </div>
          )}
          <div
            ref={feed}
            className="feed"
            role="log"
            aria-label={`Mensagens em ${title}`}
            aria-live="polite"
            aria-relevant="additions"
            onScroll={(event) => {
              const el = event.currentTarget;
              shouldStick.current =
                el.scrollHeight - el.scrollTop - el.clientHeight < 96;
              if (shouldStick.current) setUnread(false);
            }}
          >
            {query.isPending ? (
              <p>Carregando conversas…</p>
            ) : query.isError ? (
              <Button onClick={() => query.refetch()}>
                Falha na leitura. Tentar novamente
              </Button>
            ) : null}
            {term && visible?.length === 0 && (
              <p>Nenhuma mensagem encontrada.</p>
            )}
            {!term && query.data && query.data.length < 100 && (
              <motion.div
                initial={false}
                animate={{ opacity: 1 }}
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
                {query.data.length === 0 && (
                  <>
                    {" "}
                    <h3>Comece a conversa</h3>
                    <div className="ideas">
                      {ideas[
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
              </motion.div>
            )}
            {visible?.map((m, index) => {
              const previous = visible[index - 1];
              const date = new Date(m.created);
              const newDay =
                !previous ||
                date.toDateString() !==
                  new Date(previous.created).toDateString();
              const grouped =
                !term &&
                !newDay &&
                previous.author === m.author &&
                date.getTime() - Date.parse(previous.created) < 300000;
              const time = date.toLocaleTimeString("pt-BR", {
                timeStyle: "short",
              });
              return (
                <Fragment key={m.id}>
                  {newDay && (
                    <div className="day-divider">
                      {date.toLocaleDateString("pt-BR", { dateStyle: "long" })}
                    </div>
                  )}
                  <article
                    className={
                      m.author === user ? "message message-own" : "message"
                    }
                    data-grouped={grouped}
                    data-own={m.author === user}
                  >
                    {grouped ? (
                      <time className="short-time" dateTime={m.created}>
                        {time}
                      </time>
                    ) : (
                      <Avatar id={m.author} name={authorName(m.author)}/>
                    )}
                    <div className="message-content">
                      <div className={grouped ? "sr-only" : "message-meta"}>
                        <strong className="message-author">
                          {authorName(m.author)}
                        </strong>
                        {!grouped && <time dateTime={m.created}>{time}</time>}
                      </div>
                      <div className="message-tools">
 <button title="Responder" onClick={()=>{edit("> "+authorName(m.author)+": "+m.body.replace(/\s+/g," ").slice(0,160)+"\n"+text);input.current?.focus()}}>↩</button>
 {["👍","❤️","😂"].map(emoji=><button key={emoji} aria-label={"Reagir "+emoji} aria-pressed={m.reactions?.[user]===emoji} onClick={()=>change.mutate({mid:m.id,emoji})}>{emoji}</button>)}
 {m.author===user && <button title="Editar mensagem" onClick={()=>{const replacement=window.prompt("Editar mensagem",m.body);if(replacement?.trim() && replacement!==m.body)change.mutate({mid:m.id,replacement})}}>✎</button>}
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
                              await navigator.clipboard.writeText(m.body);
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
                      <div className="body message-body">{m.body}{m.edited && <small> (editada)</small>}</div>
 {[...new Set(Object.values(m.reactions??{}))].map(emoji=><button key={emoji} aria-pressed={m.reactions?.[user]===emoji} onClick={()=>change.mutate({mid:m.id,emoji})}>{emoji} {Object.values(m.reactions!).filter(e=>e===emoji).length}</button>)}
 {change.isError && change.variables.mid===m.id && <small role="alert">Falha ao alterar mensagem.</small>}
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
                const el = feed.current;
                if (el) el.scrollTop = el.scrollHeight;
                shouldStick.current = true;
                setUnread(false);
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
          <form
            className="message-composer composer"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) {
                shouldStick.current = true;
                setFilter("");
                input.current?.focus();
              }
              submit();
            }}
          >
            {user !== "local" && (
              <>
                <input
                  ref={fileInput}
                  type="file"
                  hidden
                  accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain"
                  onChange={(e) => void handleFile(e.target.files?.[0])}
                />
                <Button
                  type="button"
                  variant="ghost"
                  aria-label="Anexar arquivo"
                  disabled={uploading || send.isPending}
                  onClick={() => fileInput.current?.click()}
                >
                  <PlusCircle size={23} />
                </Button>
              </>
            )}
            <div className="composer-field">
              <label className="sr-only" htmlFor={`message-${room}`}>
                Mensagem
              </label>
              <textarea
                rows={1}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                ref={input}
                id={`message-${room}`}
                placeholder={
                  direct ? "Mensagem para @" + title : "Escreva em #" + title
                }
                maxLength={2000}
                readOnly={send.isPending}
                value={text}
                onChange={(e) => edit(e.target.value)}
              />
            </div>
            {text.length >= 1800 && (
              <small className="remaining">{2000 - text.length}</small>
            )}
            <Button
              type="button"
              variant="ghost"
              aria-label="Inserir emoji"
              title="Inserir emoji"
              disabled={send.isPending}
              popoverTarget="chat-emoji"
            >
              <Smile size={23} />
            </Button>
            <div id="chat-emoji" popover="auto" className="emoji-list">
              {[
                "😀",
                "😂",
                "🥰",
                "😎",
                "😅",
                "🥹",
                "🤔",
                "👀",
                "👍",
                "🙌",
                "❤️",
                "🎉",
                "🔥",
                "✨",
                "🎮",
                "🎧",
              ].map((emoji) => (
                <button
                  type="button"
                  key={emoji}
                  disabled={text.length + emoji.length > 2000}
                  onClick={(e) => {
                    const field = input.current;
                    const start = field?.selectionStart ?? text.length;
                    const end = field?.selectionEnd ?? start;
                    edit(text.slice(0, start) + emoji + text.slice(end));
                    e.currentTarget.parentElement?.hidePopover();
                    field?.focus();
                    requestAnimationFrame(() =>
                      field?.setSelectionRange(
                        start + emoji.length,
                        start + emoji.length,
                      ),
                    );
                  }}
                >
                  {emoji}
                </button>
              ))}
            </div>
            <Button
              aria-label="Enviar mensagem"
              title="Enviar mensagem (Enter)"
              disabled={!text.trim() || send.isPending}
            >
              <SendHorizontal size={21} />
            </Button>
          </form>
        </div>
        {showMembers && !direct && (
          <aside className="member-list" aria-label="Membros">
            <header>
              <h2>Membros — {members.length}</h2>
              <button
                aria-label="Fechar membros"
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
            {members.map((m) => (
              <div key={m.id}>
                <Avatar id={m.id} name={m.name}/>
                {m.name}
              </div>
            ))}
          </aside>
        )}
      </div>
    </section>
  );
}
function Home() {
  const account = useRef<HTMLDialogElement>(null);
  const {
    user,
    invalid,
    notice,
    login,
    mode,
    switchMode,
    loginPending,
    logout,
  } = useAccount();
  const [online, setOnline] = useState(true);
  useEffect(() => installGlobalMonitoring(), []);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return (
    <main id="conteudo" className={user ? "workspace" : undefined}>
      <a className="skip-link" href="#conteudo-principal">
        Pular para o conteúdo
      </a>
      {!user && (
        <header className="topbar">
          <a className="brand" href="/" aria-label="aura67 — início">
            <img src="/marca.svg" alt="" width="36" height="36" />
            <span className="brand-word">
              aura<span>67</span>
            </span>
          </a>
        </header>
      )}
      {!online && (
        <p className="connection-state" role="status">
          Sem conexão. As mensagens locais continuam disponíveis; o envio remoto
          será retomado ao reconectar.
        </p>
      )}
      <div id="conteudo-principal">
        {invalid && user !== "local" ? (
          <div className="auth-panel">
            <h1>Configuração incompleta</h1>
            <p>Confira a configuração do Supabase para entrar.</p>
          </div>
        ) : user === undefined ? (
          <div className="auth-panel" role="status">
            <span className="status-dot" aria-hidden="true" />
            Verificando sessão…
          </div>
        ) : !user ? (
          <div className="welcome auth-panel">
            <h1>{mode === "signup" ? "Crie sua conta" : "Boas-vindas ao aura67!"}</h1>
            <p className="auth-description">
              {mode === "signup"
                ? "Escolha um nome de usuário único e uma senha."
                : "Entre para continuar suas conversas."}
            </p>
            <form className="auth-form" onSubmit={(event) => {
              event.preventDefault();
              void login(new FormData(event.currentTarget));
            }}>
              <label htmlFor="username">Nome de usuário</label>
              <input id="username" name="username" autoComplete="username"
                autoCapitalize="none" spellCheck={false} required
                placeholder="Seu nome de usuário" />
              {mode === "signup" && <small>Use de 3 a 32 letras sem acentos, números ou sublinhados.</small>}
              <label htmlFor="password">Senha</label>
              <input key={mode} type="password" id="password" name="password" required
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                minLength={mode === "signup" ? 8 : undefined}
                placeholder={mode === "signup" ? "Pelo menos 8 caracteres" : "Sua senha"} />
              <Button disabled={loginPending}>
                {loginPending ? "Aguarde…" : mode === "signup" ? "Criar conta" : "Entrar"}
              </Button>
              <Button disabled={loginPending} type="button" variant="ghost"
                onClick={() => switchMode(mode === "login" ? "signup" : "login")}>
                {mode === "login" ? "Criar conta" : "Já tenho uma conta"}
              </Button>
            </form>
            <p className="auth-notice" aria-live="polite">
              {notice}
            </p>
          </div>
        ) : (
          <Community key={user} user={user} account={account} logout={logout}>
            {(
              room,
              title,
              nickname,
              canModerate,
              members,
              direct,
              musicOpen,
              toggleMusic,
            ) => (
              <Conversation
                key={user + room}
                user={user}
                room={room}
                title={title}
                nickname={nickname}
                canModerate={canModerate}
                members={members}
                direct={direct}
                musicOpen={musicOpen}
                toggleMusic={toggleMusic}
              />
            )}
          </Community>
        )}
      </div>
    </main>
  );
}
export default function Page() {
  const [cache] = useState(() =>
    createCache(!process.env.NEXT_PUBLIC_SUPABASE_URL),
  );
  return (
    <QueryClientProvider client={cache}>
      <MotionConfig reducedMotion="user">
        <Home />
      </MotionConfig>
    </QueryClientProvider>
  );
}
