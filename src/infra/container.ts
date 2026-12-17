import { createClient } from "@supabase/supabase-js";
import {
  Chat,
  type Draft,
  type Message,
  type Repository,
} from "../domain/chat";
import { local } from "./local";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const invalid = Boolean(url) !== Boolean(key);
export const client = url && key ? createClient(url, key) : null;
const remote = {
  async save(d: Draft) {
    const { error } = await client!
      .from("messages")
      .upsert(d, { ignoreDuplicates: true });
    if (error) throw error;
  },
  async list(room: string) {
    const { data, error } = await client!
      .from("messages")
      .select("*")
      .eq("room", room)
      .order("created", { ascending: false })
      .order("id", { ascending: false })
      .limit(100);
    if (error) throw error;
    return data.reverse() as Message[];
  },
  watch(room: string, refresh: () => void) {
    const channel = client!
      .channel("messages-" + room)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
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
const source = client ? remote : local;
const repository: Repository = {
  save: (d) => source.save(d),
  list: (room) => source.list(room),
};
export const chat = new Chat(repository);
export const watch = source.watch;
