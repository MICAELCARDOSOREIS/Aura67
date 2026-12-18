"use client";
import { Landscape } from "../src/presentation/Landscape";
import { Music } from "../src/presentation/Music";
import { Call } from "../src/presentation/Call";
import { createCache } from "../src/presentation/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Fragment, useState, useEffect, useRef } from "react";
import { motion, MotionConfig } from "motion/react";
import {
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
  const { query, text, edit, send, submit, remove, upload, download } = useChat(
    user,
    room,
  );
  const [panel, setPanel] = useState<"members" | null>(null);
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
  }, [panel]);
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
          {user !== "local" && <Call room={room} />}
          <Music
            room={room}
            open={musicOpen}
            toggle={toggleMusic}
          />
          {!direct && (
            <Button
              variant="ghost"
              title="Membros"
              aria-label="Mostrar membros"
              aria-pressed={showMembers}
              onClick={() => setPanel(showMembers ? null : "members")}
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
                      <span className="avatar" aria-hidden="true">
                        {authorName(m.author).slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <div className="message-content">
                      <div className={grouped ? "sr-only" : "message-meta"}>
                        <strong className="message-author">
                          {authorName(m.author)}
                        </strong>
                        {!grouped && <time dateTime={m.created}>{time}</time>}
                      </div>
                      <div className="message-tools">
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
                      <div className="body message-body">{m.body}</div>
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
                <span aria-hidden="true" className="avatar">
                  {m.name.slice(0, 1).toUpperCase()}
                </span>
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
    address,
    verify,
    reset,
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
            <h1>{address ? "Confira seu e-mail" : mode === "signup" ? "Crie sua conta" : "Boas-vindas ao aura67!"}</h1>
            <p className="auth-description">
              {address
                ? "Digite o código para entrar na sua conta."
                : mode === "code" ? "Receba um código no e-mail da sua conta."
                : "Sua conta ficará conectada neste navegador. Em um dispositivo compartilhado, saia ao terminar."}
            </p>
            {address ? (
              <form
                className="auth-form"
                key="otp"
                onSubmit={(e) => {
                  e.preventDefault();
                  void verify(String(new FormData(e.currentTarget).get("otp")));
                }}
              >
                <label htmlFor="otp">Código enviado para {address}</label>
                <input
                  id="otp"
                  name="otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="Digite o código"
                  required
                />
                <div className="auth-actions">
                  <Button>Entrar</Button>
                  <Button type="button" variant="ghost" onClick={reset}>
                    Usar outro e-mail
                  </Button>
                </div>
              </form>
            ) : (
              <form
                className="auth-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void login(new FormData(e.currentTarget));
                }}
              >
                {mode === "signup" && <>
                  <label htmlFor="nickname">Seu nome</label>
                  <input id="nickname" name="nickname" autoComplete="nickname" maxLength={32} required placeholder="Como quer ser chamado?" />
                </>}
                <label htmlFor="email">Seu e-mail</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="nome@exemplo.com"
                  required
                />
                {mode !== "code" && <>
                  <label htmlFor="password">Senha</label>
                  <input key={mode} type="password" id="password" name="password" required
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    minLength={mode === "signup" ? 8 : undefined}
                    placeholder={mode === "signup" ? "Pelo menos 8 caracteres" : "Sua senha"} />
                </>}
                <Button disabled={loginPending}>
                  {loginPending ? "Enviando…" : mode === "signup" ? "Criar conta" : mode === "code" ? "Receber código" : "Entrar"}
                </Button>
                <Button disabled={loginPending} type="button" variant="ghost" onClick={() => switchMode(mode === "login" ? "signup" : "login")}>
                  {mode === "login" ? "Criar conta" : "Entrar com senha"}
                </Button>
                {mode === "login" && <Button disabled={loginPending} type="button" variant="ghost" onClick={() => switchMode("code")}>Entrar com código</Button>}
              </form>
            )}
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
