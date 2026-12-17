"use client";
import { Music } from "../src/presentation/Music";
import { Call } from "../src/presentation/Call";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
    <svg
      className="art"
      viewBox="0 0 800 240"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="l">
          <stop stopColor="#6942ff" />
          <stop offset=".6" stopColor="#ad7fff" />
          <stop offset="1" stopColor="#ff78cb" />
        </linearGradient>
      </defs>
      {Array.from({ length: 42 }, (_, i) => (
        <path
          key={i}
          d={`M-10 ${95 + i * 2} C180 ${-165 + 9 * i} 225 ${352 - i * 6} 416 ${116 + i} S625 ${-60 + i * 8} 820 ${96 + i * 2}`}
          stroke="url(#l)"
          strokeWidth="1.4"
          fill="none"
        />
      ))}
    </svg>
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
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const refresh = () => setOnline(navigator.onLine);
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    return () => {
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
    };
  }, []);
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
    <section>
      {user !== "local" && <Call room={room} />}
      {user !== "local" && !online && (
        <p className="connection-banner" role="status">Sem conexão com a internet. Suas mensagens não serão enviadas até a conexão voltar.</p>
      )}
      <Music user={user} room={room} />
      <div
        ref={feed}
        className="feed"
        role="log"
        aria-label="Mensagens"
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
            <h1>Comece a conversa</h1>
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
          <article key={m.id} className={m.author === user ? "message message-own" : "message"}>
            <span className="avatar">
              {m.author === user ? "V" : m.author.slice(0, 2)}
            </span>
            <div>
              <strong>
                {m.author === user ? nickname : m.author.slice(0, 8)}
              </strong>{" "}
              <time dateTime={m.created}>
                {new Date(m.created).toLocaleString("pt-BR", {
                  dateStyle: "short",
                  timeStyle: "short",
                })}
              </time>
              <div className="body">{m.body}</div>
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
      {send.isPending && <p className="send-status" role="status">Enviando mensagem…</p>}
      {send.isError && (
        <p role="alert">Envio não confirmado. Revise sua conexão e tente enviar novamente.</p>
      )}
      <form
        className="message-composer"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <MessageCircle aria-hidden size={21} />
        <input
          ref={input}
          aria-label="Mensagem"
          placeholder={"Mensagem em #" + title}
          maxLength={2000}
          readOnly={send.isPending}
          value={text}
          onChange={(e) => edit(e.target.value)}
        />
        <Button aria-label="Enviar mensagem" disabled={!text.trim() || send.isPending || (user !== "local" && !online)}>
          <ArrowUp size={20} />
        </Button>
      </form>
    </section>
  );
}
function Home() {
  const { user, invalid, notice, login, logout, address, verify, reset } =
    useAccount();

  return (
    <main>
      <header>
        <img src="/marca.svg" alt="" width="36" height="36" />
        <b>
          aura<span>1000</span>
        </b>
        {user && (
          <small>
            {user === "local" ? (
              <>
                <HardDrive size={16} />
                Somente neste navegador
              </>
            ) : (
              <>
                <Cloud size={16} />
                Supabase
                <Button variant="ghost" aria-label="Sair" onClick={logout}>
                  <LogOut size={18} />
                </Button>
              </>
            )}
          </small>
        )}
      </header>
      {invalid ? (
        <p>Configuração incompleta do Supabase.</p>
      ) : user === undefined ? (
        <p>Verificando sessão…</p>
      ) : !user ? (
        <div className="welcome">
          <Landscape />
          <h1>Entre ou crie sua conta</h1>
          {address ? (
            <form
              key="otp"
              onSubmit={(e) => {
                e.preventDefault();
                void verify(String(new FormData(e.currentTarget).get("otp")));
              }}
            >
              <input
                name="otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                aria-label="Código"
                placeholder="Código"
                required
              />
              <Button>Entrar</Button>
              <Button type="button" variant="ghost" onClick={reset}>
                Voltar
              </Button>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void login(String(new FormData(e.currentTarget).get("email")));
              }}
            >
              <input
                name="email"
                type="email"
                aria-label="E-mail"
                placeholder="Seu e-mail"
                required
              />
              <Button>Receber código</Button>
            </form>
          )}
          <p role="status">{notice}</p>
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
    </main>
  );
}
export default function Page() {
  const [cache] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={cache}>
      <MotionConfig reducedMotion="user">
        <Home />
      </MotionConfig>
    </QueryClientProvider>
  );
}
