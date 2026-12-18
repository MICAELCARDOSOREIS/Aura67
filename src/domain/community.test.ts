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
