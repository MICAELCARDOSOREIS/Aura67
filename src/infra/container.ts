import { createClient } from "@supabase/supabase-js";
import {
  Chat,
  type Draft,
  type Message,
  type Repository,
} from "../domain/chat";
import { local } from "./local";
import { messageSearchPattern } from "./messageSearch";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const invalid = Boolean(url) !== Boolean(key);
export const client =
  url && key
    ? createClient(url, key, {
        auth: { persistSession: true, autoRefreshToken: true },
      })
    : null;
const remote = {
  async change(action: import("../domain/chat").Change) {
    const { error } = await client!.rpc("change_message", action);
    if (error) throw error;
  },
  async save(d: Draft) {
    const { error } = await client!
      .from("messages")
      .upsert(d, { ignoreDuplicates: true });
    if (error) throw error;
  },
  list(room: string) {
    return queryMessages(room);
  },
  // Busca no servidor sobre as mensagens retidas da sala (máx. 100, pela
  // retenção), com o mesmo grant de leitura e a mesma RLS do histórico:
  // quem não pode ler a sala não encontra nada. Sem índice de texto no
  // schema, o filtro roda sobre as linhas da sala do índice de histórico.
  search(room: string, term: string) {
    return queryMessages(room, term);
  },
  async remove(id: string) {
    const { error } = await client!.rpc("delete_message", { message_id: id });
    if (error) throw error;
  },
  watch(room: string, refresh: () => void) {
    const channel = client!
      .channel("messages-" + room)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "messages",
          filter: "room=eq." + room,
        },
        refresh,
      )
      .subscribe((state) => {
        if (state === "SUBSCRIBED") refresh();
      });
    return () => {
      void client!.removeChannel(channel);
    };
  },
};
async function queryMessages(room: string, term?: string) {
  const history = (fields: string) => {
    const query = client!.from("messages").select(fields).eq("room", room);
    return (term === undefined
      ? query
      : query.filter("body", "imatch", messageSearchPattern(term))
    )
      .order("created", { ascending: false })
      .order("id", { ascending: false })
      .limit(100);
  };
  let result = await history("*,attachments(object_key,filename)");
  // Durante a atualização, o PostgREST pode ainda não conhecer a relação.
  if (result.error?.code === "PGRST200") result = await history("*");
  if (result.error) throw result.error;
  return (result.data as unknown as Message[]).reverse().map((message) => {
    const files = message.attachments;
    return files && !Array.isArray(files)
      ? { ...message, attachments: [files] }
      : message;
  });
}
const source = client ? remote : local;
const repository: Repository = {
  save: (d) => source.save(d),
  list: (room) => source.list(room),
  search: (room, term) => source.search(room, term),
  change: (action) => source.change(action),
  remove: (id) => source.remove(id),
};
export const chat = new Chat(repository);
export const watch = source.watch;
