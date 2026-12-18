"use client";
import { useState, useEffect, useRef } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { useAccount } from "../src/presentation/useChat";
import { createCache } from "../src/presentation/queryClient";
import { Button } from "../src/presentation/button";
import { focusRing } from "../src/presentation/ui";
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
    <main
      id="conteudo"
      className={`mx-auto flex h-dvh w-full flex-col ${user ? "workspace min-h-0 max-w-none bg-surface-raised px-0" : "min-h-[520px] max-w-[1440px] px-8"}`}
    >
      <a
        className={`skip-link absolute left-4 top-[-80px] z-[100] inline-flex min-h-11 items-center rounded-xl border border-line bg-accent px-3.5 py-2.5 font-semibold text-on-accent focus-visible:top-4 ${focusRing}`}
        href="#conteudo-principal"
      >
        Pular para o conteúdo
      </a>
      {!user && (
        <header className="topbar flex min-h-[76px] items-center justify-between gap-4">
          <a
            className={`brand inline-flex min-h-11 items-center gap-2.5 rounded-xl text-ink no-underline ${focusRing}`}
            href="/"
            aria-label="aura67 — início"
          >
            <img className="block rounded-[11px]" src="/marca.svg" alt="" width="36" height="36" />
            <span className="brand-word text-[23px] font-semibold leading-none tracking-[-0.045em]">
              aura<span>67</span>
            </span>
          </a>
        </header>
      )}
      {!online && (
        <p className="connection-state border border-line bg-surface px-3 py-2 text-muted" role="status">
          Sem conexão. As mensagens locais continuam disponíveis; o envio remoto
          será retomado ao reconectar.
        </p>
      )}
      <div
        id="conteudo-principal"
        tabIndex={-1}
        className="flex min-h-0 flex-1 flex-col focus:outline-none"
      >
        {invalid && user !== "local" ? (
          <div className="auth-panel mx-auto my-auto w-full max-w-[476px] rounded-[10px] border border-line bg-surface p-[clamp(24px,5vw,44px)] shadow-[0_24px_70px_rgb(0_0_0_/_22%)]">
            <h1>Configuração incompleta</h1>
            <p>Confira a configuração do Supabase para entrar.</p>
          </div>
        ) : user === undefined ? (
          <div className="auth-panel mx-auto my-auto w-full max-w-[476px] rounded-[10px] border border-line bg-surface p-[clamp(24px,5vw,44px)] shadow-[0_24px_70px_rgb(0_0_0_/_22%)]" role="status">
            <span className="status-dot" aria-hidden="true" />
            Verificando sessão…
          </div>
        ) : !user ? (
          <div className="welcome auth-panel mx-auto my-auto w-full max-w-[476px] rounded-[10px] border border-line bg-surface p-[clamp(24px,5vw,44px)] shadow-[0_24px_70px_rgb(0_0_0_/_22%)] text-center">
            <h1>
              {mode === "signup" ? "Crie sua conta" : "Boas-vindas ao aura67!"}
            </h1>
            <p className="auth-description">
              {mode === "signup"
                ? "Escolha um nome de usuário único e uma senha."
                : "Entre para continuar suas conversas."}
            </p>
            <form
              className="auth-form mt-6 flex flex-col gap-3 text-left"
              onSubmit={(event) => {
                event.preventDefault();
                void login(new FormData(event.currentTarget));
              }}
            >
              <label htmlFor="username">Nome de usuário</label>
              <input
                className="min-h-11!"
                id="username"
                aria-describedby={
                  mode === "signup" ? "username-hint" : undefined
                }
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                placeholder="Seu nome de usuário"
              />
              {mode === "signup" && (
                <small id="username-hint">
                  Use de 3 a 32 letras sem acentos, números ou sublinhados.
                </small>
              )}
              <label htmlFor="password">Senha</label>
              <input
                className="min-h-11!"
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
            <p className="auth-notice" role="status" aria-live="polite">
              {notice}
            </p>
          </div>
        ) : (
          <Community key={user} user={user} account={account} logout={logout}>
            {(view) => (
              <Conversation
                key={user + view.room}
                user={user}
                room={view.room}
                title={view.title}
                nickname={view.nickname}
                canModerate={view.canModerate}
                members={view.members}
                direct={view.direct}
                musicOpen={view.musicOpen}
                toggleMusic={view.toggleMusic}
                composerRef={view.composerRef}
                onInvite={view.onInvite}
                onCreateChannel={view.onCreateChannel}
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
