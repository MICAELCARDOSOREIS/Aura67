import { it, expect, vi } from "vitest";
import { Chat } from "./chat";
it("recusa conteúdo vazio e textos longos antes de gravar", async () => {
  const save = vi.fn(),
    chat = new Chat({ save, list: async () => [] });
  for (const body of ["  ", "x".repeat(2001)])
    await expect(
      chat.send("geral", body, crypto.randomUUID()),
    ).rejects.toThrow();
  expect(save).not.toHaveBeenCalled();
});
it("preserva a chave no reenvio e normaliza espaços", async () => {
  const save = vi.fn(),
    chat = new Chat({ save, list: async () => [] }),
    id = crypto.randomUUID();
  await chat.send("geral", " oi ", id);
  await chat.send("geral", "oi", id);
  expect(save.mock.calls).toEqual([
    [{ room: "geral", body: "oi", id }],
    [{ room: "geral", body: "oi", id }],
  ]);
});
it("busca valida sala e termo antes de consultar o repositório", async () => {
  const search = vi.fn(async () => []),
    chat = new Chat({ save: vi.fn(), list: async () => [], search });
  await chat.search("geral", "  oi  ");
  expect(search).toHaveBeenCalledWith("geral", "oi");
  for (const [room, term] of [
    ["geral", "   "],
    ["geral", "x".repeat(2001)],
    ["sala-inválida", "oi"],
  ] as const)
    expect(() => chat.search(room, term)).toThrow();
  expect(search).toHaveBeenCalledTimes(1);
  expect(() =>
    new Chat({ save: vi.fn(), list: async () => [] }).search("geral", "oi"),
  ).toThrow("Busca indisponível");
});
