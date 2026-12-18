import { it, expect } from "vitest";
import { drafts } from "./drafts";
function memory() {
  const map = new Map<string, string>();
  return () => ({
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  });
}
it("reabre a aba com a mesma chave de envio e isola conta e canal", () => {
  const storage = memory();
  const a = drafts("ana", "geral", storage);
  const original = a.prepare("olá");
  const reloaded = drafts("ana", "geral", storage);
  expect(reloaded.prepare(reloaded.read())).toEqual(original);
  expect(drafts("bia", "geral", storage).read()).toBe("");
  expect(drafts("ana", "jogos", storage).read()).toBe("");
  reloaded.confirm(original.id);
  expect(a.read()).toBe("");
  expect(a.prepare("olá").id).not.toBe(original.id);
});
it("confirmação tardia preserva o novo rascunho", () => {
  const a = drafts("ana", "geral", memory());
  const old = a.prepare("um");
  a.edit("dois");
  a.confirm(old.id);
  expect(a.read()).toBe("dois");
  expect(a.prepare("dois").id).not.toBe(old.id);
});
it("mantém envio em memória quando o navegador bloqueia storage", () => {
  const a = drafts("ana", "geral", () => {
    throw Error();
  });
  expect(a.prepare("mensagem").body).toBe("mensagem");
});
