import { validate, type Action, type Directory } from "../domain/community";

// Decisões puras extraídas de useCommunity.ts: mesmos textos pt-BR e mesma
// ordem de checagens do hook, testáveis em node sem navegador.
export type Contact = Directory["contacts"][number];

export function friendTarget(input: string): string {
  return input.trim().toLowerCase();
}

export function inviteCode(input: string): string {
  return input.split("#convite=").at(-1)!;
}

export function actionNotice(op: Action, failed: boolean): string {
  if (failed)
    return op === "join"
      ? "Confira o convite e a conexão. O convite pode ter expirado ou já ter sido usado."
      : "Não foi possível concluir. Confira os dados, permissões e conexão.";
  return op === "join"
    ? "Você entrou no servidor."
    : op === "create"
      ? "Servidor criado."
      : op === "request"
        ? "Pedido enviado."
        : "Alteração salva.";
}

export function requestFriendNotice(
  user: string,
  input: string,
  contacts: Contact[] | undefined,
): string | null {
  const id = friendTarget(input);
  try {
    validate("request", id);
  } catch {
    return "ID inválido. Copie o ID completo na aba Amigos.";
  }
  if (id === user) return "Esse é o seu ID. Use o ID de outra pessoa.";
  const contact = contacts?.find(
    (c) => c.sender === id || c.recipient === id,
  );
  if (!contact) return null;
  return contact.room
    ? "Vocês já são amigos."
    : contact.sender === user
      ? "Você já enviou um pedido."
      : "Você já recebeu um pedido dessa pessoa.";
}
