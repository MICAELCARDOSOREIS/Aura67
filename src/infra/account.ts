import { client } from "./container";

export function authenticate(mode: "signup" | "login", username: string, password: string) {
  // O identificador interno é estável mesmo após mudanças de apelido.
  const email = mode === "login" && username.includes("@")
    ? username
    : username.toLowerCase() + "@users.aura67.invalid";
  return mode === "signup"
    ? client!.auth.signUp({ email, password, options: { data: { nickname: username } } })
    : client!.auth.signInWithPassword({ email, password });
}
