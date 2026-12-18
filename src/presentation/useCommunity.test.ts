import { describe, expect, it } from "vitest";
import {
  actionNotice,
  friendTarget,
  inviteCode,
  requestFriendNotice,
} from "./communityGuards";
import { useCommunity } from "./useCommunity";

const friend = crypto.randomUUID();
const stranger = crypto.randomUUID();
const me = crypto.randomUUID();

describe("avisos por operação do useCommunity", () => {
  it("traduz sucesso de join, create e request", () => {
    expect(actionNotice("join", false)).toBe("Você entrou no servidor.");
    expect(actionNotice("create", false)).toBe("Servidor criado.");
    expect(actionNotice("request", false)).toBe("Pedido enviado.");
    expect(actionNotice("channel", false)).toBe("Alteração salva.");
    expect(actionNotice("invite", false)).toBe("Alteração salva.");
    expect(actionNotice("accept", false)).toBe("Alteração salva.");
    expect(actionNotice("decline", false)).toBe("Alteração salva.");
    expect(actionNotice("profile", false)).toBe("Alteração salva.");
  });

  it("traduz falha de join e das demais operações", () => {
    expect(actionNotice("join", true)).toBe(
      "Confira o convite e a conexão. O convite pode ter expirado ou já ter sido usado.",
    );
    expect(actionNotice("create", true)).toBe(
      "Não foi possível concluir. Confira os dados, permissões e conexão.",
    );
    expect(actionNotice("request", true)).toBe(
      "Não foi possível concluir. Confira os dados, permissões e conexão.",
    );
  });
});

describe("regras de pedido de amizade", () => {
  it("normaliza o ID informado", () => {
    expect(friendTarget("  " + friend.toUpperCase() + "  ")).toBe(friend);
    expect(friendTarget("Micael")).toBe("micael");
  });

  it("rejeita ID inválido, o próprio ID e bloqueia contatos existentes", () => {
    expect(requestFriendNotice(me, "não-é-uuid", [])).toBe(
      "ID inválido. Copie o ID completo na aba Amigos.",
    );
    expect(requestFriendNotice(me, me, [])).toBe(
      "Esse é o seu ID. Use o ID de outra pessoa.",
    );
    expect(
      requestFriendNotice(me, friend, [
        { sender: stranger, recipient: stranger, room: null },
      ]),
    ).toBeNull();
    expect(requestFriendNotice(me, friend, undefined)).toBeNull();
    expect(
      requestFriendNotice(me, friend, [
        { sender: friend, recipient: me, room: "sala-1" },
      ]),
    ).toBe("Vocês já são amigos.");
    expect(
      requestFriendNotice(me, friend, [
        { sender: me, recipient: friend, room: null },
      ]),
    ).toBe("Você já enviou um pedido.");
    expect(
      requestFriendNotice(me, friend, [
        { sender: friend, recipient: me, room: null },
      ]),
    ).toBe("Você já recebeu um pedido dessa pessoa.");
  });
});

describe("código de convite", () => {
  it("extrai a última parte após o marcador", () => {
    expect(inviteCode("https://aura67.app/entrar#convite=abc123")).toBe(
      "abc123",
    );
    expect(inviteCode("a#convite=1#convite=2")).toBe("2");
    expect(inviteCode("sem-marcador")).toBe("sem-marcador");
  });
});

describe("ligação com o ViewModel", () => {
  it("mantém useCommunity como hook exportado", () => {
    expect(typeof useCommunity).toBe("function");
  });
});
