import type { Draft } from "../domain/chat";

type StoragePort = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export function drafts(
  user: string,
  room: string,
  storage: () => StoragePort = () => sessionStorage,
) {
  const key = "aura.draft." + user + "." + room;
  const ticket = key + ".pending";
  function read() {
    try {
      return storage().getItem(key) ?? "";
    } catch {
      return "";
    }
  }
  function edit(text: string) {
    try {
      const store = storage();
      store.removeItem(ticket);
      if (text) store.setItem(key, text);
      else store.removeItem(key);
    } catch {
      /* A edição também funciona sem armazenamento. */
    }
  }
  function prepare(body: string): Draft {
    try {
      const store = storage();
      const id = store.getItem(ticket);
      if (id && read() === body) return { room, body, id };
    } catch {}
    const draft = { room, body, id: crypto.randomUUID() };
    edit(body);
    try {
      if (read() === body) storage().setItem(ticket, draft.id);
    } catch {}
    return draft;
  }
  function confirm(id: string) {
    try {
      if (storage().getItem(ticket) === id) edit("");
    } catch {}
  }
  return { read, edit, prepare, confirm };
}
