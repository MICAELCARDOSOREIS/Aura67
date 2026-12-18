import type { Draft } from "../domain/chat";

// Guardas puras extraídas de useChat.ts para permitir teste unitário em node
// sem navegador: mesmos textos e mesmas decisões do hook.
export type LoginMode = "login" | "signup";
export type AuthError = { status?: number; code?: string };

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,32}$/;

export function usernameProblem(
  mode: LoginMode,
  username: string,
): string | null {
  const legacy = mode === "login" && username.includes("@");
  return !legacy && !USERNAME_PATTERN.test(username)
    ? "Use de 3 a 32 letras sem acentos, números ou sublinhados."
    : null;
}

export function authFailureNotice(mode: LoginMode, error: AuthError): string {
  if (error.status === 429)
    return "Muitas tentativas. Aguarde e tente novamente.";
  if (error.code === "user_already_exists" || error.code === "email_exists")
    return "Nome de usuário indisponível. Escolha outro.";
  return mode === "signup"
    ? "Não foi possível criar a conta. Confira o nome e a senha."
    : "Nome de usuário ou senha incorretos.";
}

export function canSend(text: string, busy: boolean): boolean {
  return Boolean(text.trim()) && !busy;
}

export function draftToSend(
  pending: Draft | undefined,
  text: string,
  prepare: (body: string) => Draft,
): Draft {
  return pending ?? prepare(text);
}
