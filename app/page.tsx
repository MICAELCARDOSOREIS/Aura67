"use client";
import { Music } from "../src/presentation/Music";
import { Call } from "../src/presentation/Call";
import { createCache } from "../src/presentation/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { useState, useEffect, useRef } from "react";
import { motion, MotionConfig } from "motion/react";
import { ArrowUp, LogOut, MessageCircle, HardDrive, Cloud } from "lucide-react";
import { useAccount, useChat } from "../src/presentation/useChat";
import { rooms, type Draft } from "../src/domain/chat";
import { Button } from "../src/presentation/button";
import { Community } from "../src/presentation/Community";
const ideas = [
  ["Qual foi a melhor parte do seu dia?", "O que vocês estão fazendo hoje?"],
  ["Que música está no repeat?", "Me indiquem um álbum!"],
  ["Quem topa uma partida?", "Qual jogo vocês recomendam?"],
];
function Landscape() {
  return (
    <div className="welcome-mark" aria-hidden="true">
      <MessageCircle size={34} strokeWidth={1.6} />
    </div>
  );
}
function Conversation({
  user,
  room,
  title,
  nickname,
}: {
  title: string;
  nickname: string;
  user: string;
  room: Draft["room"];
}) {
  const { query, text, edit, send, submit } = useChat(user, room);
  const feed = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const last = query.data?.at(-1);
  const shouldStick = useRef(true);
  const [unread, setUnread] = useState(false);
  useEffect(() => {
    const el = feed.current;
    if (!el) return;
    if (shouldStick.current) {
      el.scrollTop = el.scrollHeight;
      setUnread(false);
    } else if (last) {
      setUnread(true);
    }
  }, [last?.id, last]);
  return (
    <section className="conversation" aria-labelledby={`channel-${room}`}>
      <div className="conversation-head">
        <div className="channel-heading">
          <span className="channel-mark" aria-hidden="true">
            <MessageCircle size={18} />
          </span>
          <div>
            <p className="eyebrow">Conversa</p>
            <h1 id={`channel-${room}`}>{title}</h1>
          </div>
        </div>
        <div className="conversation-actions">
          {user !== "local" && <Call room={room} />}
          <Music user={user} room={room} />
        </div>
      </div>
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
        {query.data?.length === 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="welcome"
          >
            <Landscape />
            <h2>Comece a conversa</h2>
            <p>Envie a primeira mensagem em #{title}.</p>
            <div className="ideas">
              {ideas[
                Math.max(
                  0,
                  rooms.findIndex((r) => r === title),
                )
              ].map((s) => (
                <Button
                  key={s}
                  variant="ghost"
                  disabled={send.isPending}
                  onClick={() => {
                    edit(s);
                    input.current?.focus();
                  }}
                >
                  {s}
                </Button>
              ))}
            </div>
          </motion.div>
        )}
        {query.data?.map((m) => (
          <article
            key={m.id}
            className={m.author === user ? "message message-own" : "message"}
            data-own={m.author === user}
          >
            <span className="avatar" aria-hidden="true">
              {m.author === user ? "V" : m.author.slice(0, 2)}
            </span>
            <div className="message-content">
              <div className="message-meta">
                <strong className="message-author">
                  {m.author === user ? nickname : m.author.slice(0, 8)}
                </strong>
                <time dateTime={m.created}>
                  {new Date(m.created).toLocaleString("pt-BR", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </time>
              </div>
              <div className="body message-body">{m.body}</div>
            </div>
          </article>
        ))}
      </div>
      {unread && (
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
      <form
        className="message-composer composer"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="composer-field">
          <label htmlFor={`message-${room}`}>Mensagem</label>
          <input
            ref={input}
            id={`message-${room}`}
            placeholder={"Escreva em #" + title}
            maxLength={2000}
            readOnly={send.isPending}
            value={text}
            onChange={(e) => edit(e.target.value)}
          />
        </div>
        <Button
          aria-label="Enviar mensagem"
          disabled={!text.trim() || send.isPending}
        >
          <ArrowUp size={20} />
        </Button>
      </form>
    </section>
  );
}
function Home() {
  const { user, invalid, notice, login, logout, address, verify, reset } =
    useAccount();
  const [online, setOnline] = useState(true);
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
    <main id="conteudo">
      <a className="skip-link" href="#conteudo-principal">
        Pular para o conteúdo
      </a>
      <header className="topbar">
        <a className="brand" href="/" aria-label="aura67 — início">
          <img src="/marca.svg" alt="" width="36" height="36" />
          <span className="brand-word">
            aura<span>67</span>
          </span>
        </a>
        {user && (
          <div className="account-status">
            {user === "local" ? (
              <>
                <HardDrive size={16} aria-hidden="true" />
                <span>Somente neste navegador</span>
              </>
            ) : (
              <>
                <Cloud size={16} aria-hidden="true" />
                <span>Conectado à comunidade</span>
                <Button variant="ghost" aria-label="Sair" onClick={logout}>
                  <LogOut size={18} />
                </Button>
              </>
            )}
          </div>
        )}
      </header>
      {!online && (
        <p className="connection-state" role="status">
          Sem conexão. As mensagens locais continuam disponíveis; o envio remoto
          será retomado ao reconectar.
        </p>
      )}
      <div id="conteudo-principal">
        {invalid ? (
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
            <Landscape />
            <p className="eyebrow">Seu espaço, do seu jeito</p>
            <h1>Converse com sua comunidade</h1>
            <p className="auth-description">
              Entre para acompanhar conversas, música e os espaços que vocês
              criaram.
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
                  void login(
                    String(new FormData(e.currentTarget).get("email")),
                  );
                }}
              >
                <label htmlFor="email">Seu e-mail</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="nome@exemplo.com"
                  required
                />
                <Button>Receber código</Button>
              </form>
            )}
            <p className="auth-notice" aria-live="polite">
              {notice}
            </p>
          </div>
        ) : (
          <Community key={user} user={user}>
            {(room, title, nickname) => (
              <Conversation
                key={user + room}
                user={user}
                room={room}
                title={title}
                nickname={nickname}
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
