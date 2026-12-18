import { expect, it } from "vitest";
import { changeLocal, initial, validate, visiblePresence } from "./community";
it("separa canais de mesmo nome em servidores distintos", () => {
  const a = changeLocal(initial, validate("create", "Um"));
  const b = changeLocal(a.data, validate("create", "Dois"));
  expect(b.data.channels.filter((c) => c.name === "geral")).toHaveLength(3);
  const c = changeLocal(b.data, validate("channel", "sala", a.id));
  expect(c.data.channels.find((r) => r.id === c.id)?.space_id).toBe(a.id);
  expect(() =>
    changeLocal(c.data, validate("channel", "sala", a.id)),
  ).toThrow();
  expect(() => changeLocal(initial, validate("invite", "", a.id))).toThrow();
});
it("rejeita ID inválido e nomes vazios", () => {
  expect(() => validate("join", "x")).toThrow();
  expect(() => validate("create", "  ")).toThrow();
});
it("valida opções de canal e convite e aplica mudanças locais de servidor", () => {
  const created = changeLocal(initial, validate("create", "Comunidade"));
  const channel = changeLocal(
    created.data,
    validate("channel", " voz ", created.id, {
      channelKind: "voice",
      topic: " Conversa ao vivo ",
    }),
  );
  expect(
    channel.data.channels.find((item) => item.id === channel.id),
  ).toMatchObject({
    kind: "voice",
    topic: "Conversa ao vivo",
  });
  expect(
    validate("invite", "", created.id, { maxUses: 25, expiresInHours: 48 }),
  ).toMatchObject({
    maxUses: 25,
    expiresInHours: 48,
  });
  expect(() => validate("invite", "", created.id, { maxUses: 0 })).toThrow();
  expect(() =>
    validate("channel", "ok", created.id, { topic: "x".repeat(121) }),
  ).toThrow();

  const renamed = changeLocal(
    created.data,
    validate("rename", "Novo nome", created.id),
  );
  expect(
    renamed.data.spaces.find((space) => space.id === created.id)?.name,
  ).toBe("Novo nome");
  const removed = changeLocal(renamed.data, validate("delete", "", created.id));
  expect(removed.data.spaces.some((space) => space.id === created.id)).toBe(
    false,
  );
  expect(
    removed.data.channels.some((item) => item.space_id === created.id),
  ).toBe(false);
  expect(
    removed.data.roster?.some((item) => item.space_id === created.id),
  ).toBe(false);
});
it("deriva presença visível a partir do perfil e da janela de 90 segundos", () => {
  const seen = new Date().toISOString();
  const fresh = { user_id: "u1", nickname: "Ana", presence: "Ausente", seen };
  expect(visiblePresence(fresh, "u1")).toBe("Ausente");
  expect(
    visiblePresence(
      { ...fresh, seen: new Date(Date.now() - 120_000).toISOString() },
      "u1",
    ),
  ).toBe("Offline");
  expect(visiblePresence({ ...fresh, presence: "Invisível" }, "u1")).toBe(
    "Offline",
  );
  expect(visiblePresence({ ...fresh, seen: undefined }, "local")).toBe(
    "Ausente",
  );
  expect(visiblePresence(undefined, "u1")).toBe("Offline");
  expect(visiblePresence({ user_id: "u1", nickname: "Ana" }, "u1")).toBe(
    "Offline",
  );
});
