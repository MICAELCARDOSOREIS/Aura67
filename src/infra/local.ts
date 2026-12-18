import type { Message, Draft } from "../domain/chat";
let db: Promise<IDBDatabase> | undefined;
function open() {
  return (db ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("aura1000", 1);
    req.onupgradeneeded = () =>
      req.result
        .createObjectStore("messages", { keyPath: "id" })
        .createIndex("history", ["room", "created"]);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      db = undefined;
      reject(req.error);
    };
  }));
}
export const local = {
  async change(action: import("../domain/chat").Change) {
    const conn = await open();
    let room = "";
    await new Promise<void>((resolve, reject) => {
      const tx = conn.transaction("messages", "readwrite"),
        store = tx.objectStore("messages"),
        req = store.get(action.mid);
      req.onsuccess = () => {
        const m: Message = req.result;
        if (!m || m.author !== "local") return tx.abort();
        room = m.room;
        if ("replacement" in action) {
          m.body = action.replacement;
          m.edited = true;
        } else {
          const r = (m.reactions ??= {});
          if (r.local === action.emoji) delete r.local;
          else r.local = action.emoji;
        }
        store.put(m);
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    const bus = new BroadcastChannel("aura1000");
    bus.postMessage(room);
    bus.close();
  },
  async save(d: Draft) {
    const conn = await open();
    await new Promise<void>((resolve, reject) => {
      const tx = conn.transaction("messages", "readwrite");
      const store = tx.objectStore("messages"),
        existing = store.get(d.id);
      existing.onsuccess = () => {
        if (!existing.result)
          store.add({
            ...d,
            author: "local",
            created: new Date().toISOString(),
          });
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    const bus = new BroadcastChannel("aura1000");
    bus.postMessage(d.room);
    bus.close();
    await new Promise<void>((resolve, reject) => {
      const tx = conn.transaction("messages", "readwrite");
      const store = tx.objectStore("messages");
      const index = store.index("history");
      const rows: IDBValidKey[] = [];
      const req = index.openCursor(
        IDBKeyRange.bound([d.room, ""], [d.room, "~"]),
        "prev",
      );
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        rows.push(cursor.primaryKey);
        if (rows.length > 100) store.delete(cursor.primaryKey);
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  },
  async list(room: string) {
    const conn = await open();
    return new Promise<Message[]>((resolve, reject) => {
      const rows: Message[] = [];
      const req = conn
        .transaction("messages")
        .objectStore("messages")
        .index("history")
        .openCursor(IDBKeyRange.bound([room, ""], [room, "~"]), "prev");
      req.onsuccess = () => {
        const c = req.result;
        if (!c || rows.length === 100) return resolve(rows.reverse());
        rows.push(c.value);
        c.continue();
      };
      req.onerror = () => reject(req.error);
    });
  },
  async search(room: string, term: string) {
    const needle = term.toLocaleLowerCase("pt-BR");
    return (await this.list(room)).filter((message) =>
      message.body.toLocaleLowerCase("pt-BR").includes(needle),
    );
  },
  async remove(id: string) {
    const conn = await open();
    let room = "";
    await new Promise<void>((resolve, reject) => {
      const tx = conn.transaction("messages", "readwrite");
      const store = tx.objectStore("messages");
      const get = store.get(id);
      get.onsuccess = () => {
        if (get.result) {
          room = (get.result as Message).room;
          store.delete(id);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    if (room) {
      const bus = new BroadcastChannel("aura1000");
      bus.postMessage(room);
      bus.close();
    }
  },
  async removeRooms(rooms: string[]) {
    if (!rooms.length) return;
    const conn = await open();
    await new Promise<void>((resolve, reject) => {
      const tx = conn.transaction("messages", "readwrite");
      const index = tx.objectStore("messages").index("history");
      for (const room of rooms) {
        const req = index.openCursor(
          IDBKeyRange.bound([room, ""], [room, "~"]),
        );
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) return;
          cursor.delete();
          cursor.continue();
        };
      }
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
    const bus = new BroadcastChannel("aura1000");
    rooms.forEach((room) => bus.postMessage(room));
    bus.close();
  },
  watch(room: string, refresh: () => void) {
    const bus = new BroadcastChannel("aura1000");
    bus.onmessage = (e) => {
      if (e.data === room) refresh();
    };
    return () => bus.close();
  },
};
