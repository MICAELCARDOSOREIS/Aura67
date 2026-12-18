import { describe, expect, it } from "vitest";
import type { Draft } from "../domain/chat";
import {
  authFailureNotice,
  canSend,
  draftToSend,
  usernameProblem,
} from "./chatGuards";
import { useChat, useRoom } from "./useChat";

describe("guardas de envio e de login do useChat", () => {
  it("só libera o envio quando há texto e nenhuma tentativa em curso", () => {
    expect(canSend("", false)).toBe(false);
    expect(canSend("   \n\t", false)).toBe(false);
    expect(canSend("olá", false)).toBe(true);
    expect(canSend("olá", true)).toBe(false);
  });

  it("reaproveita o rascunho pendente e prepara um novo só quando preciso", () => {
    const pending: Draft = {
      room: "geral",
      body: "primeira tentativa",
      id: crypto.randomUUID(),
    };
    let prepared = 0;
    const prepare = (body: string): Draft => {
      prepared += 1;
      return { room: "geral", body, id: crypto.randomUUID() };
    };
    expect(draftToSend(pending, "novo texto", prepare)).toBe(pending);
    expect(prepared).toBe(0);
    const fresh = draftToSend(undefined, "novo texto", prepare);
    expect(fresh.body).toBe("novo texto");
    expect(fresh.room).toBe("geral");
    expect(prepared).toBe(1);
  });

  it("valida o nome de usuário com exceção para login legado por e-mail", () => {
    const rule = "Use de 3 a 32 letras sem acentos, números ou sublinhados.";
    expect(usernameProblem("signup", "ab")).toBe(rule);
    expect(usernameProblem("login", "nome curto")).toBe(rule);
    expect(usernameProblem("login", "usuário")).toBe(rule);
    expect(usernameProblem("login", "micael_reis_9")).toBeNull();
    expect(usernameProblem("login", "contato@exemplo.com")).toBeNull();
    expect(usernameProblem("signup", "contato@exemplo.com")).toBe(rule);
  });

  it("mapeia falhas de autenticação para os avisos em pt-BR", () => {
    expect(authFailureNotice("login", { status: 429 })).toBe(
      "Muitas tentativas. Aguarde e tente novamente.",
    );
    expect(authFailureNotice("signup", { code: "user_already_exists" })).toBe(
      "Nome de usuário indisponível. Escolha outro.",
    );
    expect(authFailureNotice("login", { code: "email_exists" })).toBe(
      "Nome de usuário indisponível. Escolha outro.",
    );
    expect(authFailureNotice("signup", {})).toBe(
      "Não foi possível criar a conta. Confira o nome e a senha.",
    );
    expect(authFailureNotice("login", {})).toBe(
      "Nome de usuário ou senha incorretos.",
    );
  });

  it("mantém o hook e a sala selecionada disponíveis como ViewModel", () => {
    expect(typeof useChat).toBe("function");
    expect(useRoom.getState().room).toBe("geral");
    useRoom.getState().select("jogos");
    expect(useRoom.getState().room).toBe("jogos");
    useRoom.getState().select("geral");
  });
});
