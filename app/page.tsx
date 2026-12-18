"use client";
import { useState, useEffect, useRef } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { useAccount } from "../src/presentation/useChat";
import { createCache } from "../src/presentation/queryClient";
import { Button } from "../src/presentation/button";
import { Community } from "../src/presentation/Community";
import { Conversation } from "../src/presentation/Conversation";
import { useTelemetry } from "../src/presentation/useTelemetry";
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
  useTelemetry();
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
            <h1>
              {mode === "signup" ? "Crie sua conta" : "Boas-vindas ao aura67!"}
            </h1>
            <p className="auth-description">
              {mode === "signup"
                ? "Escolha um nome de usuário único e uma senha."
                : "Entre para continuar suas conversas."}
            </p>
            <form
              className="auth-form"
              onSubmit={(event) => {
                event.preventDefault();
                void login(new FormData(event.currentTarget));
              }}
            >
              <label htmlFor="username">Nome de usuário</label>
              <input
                id="username"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                placeholder="Seu nome de usuário"
              />
              {mode === "signup" && (
                <small>
                  Use de 3 a 32 letras sem acentos, números ou sublinhados.
                </small>
              )}
              <label htmlFor="password">Senha</label>
              <input
                key={mode}
                type="password"
                id="password"
                name="password"
                required
                autoComplete={
                  mode === "signup" ? "new-password" : "current-password"
                }
                minLength={mode === "signup" ? 8 : undefined}
                placeholder={
                  mode === "signup" ? "Pelo menos 8 caracteres" : "Sua senha"
                }
              />
              <Button disabled={loginPending}>
                {loginPending
                  ? "Aguarde…"
                  : mode === "signup"
                    ? "Criar conta"
                    : "Entrar"}
              </Button>
              <Button
                disabled={loginPending}
                type="button"
                variant="ghost"
                onClick={() =>
                  switchMode(mode === "login" ? "signup" : "login")
                }
              >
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
