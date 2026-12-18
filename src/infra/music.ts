import { empty, updateQueue, type Queue } from "../domain/music";
import { client, isLocalGuest } from "./container";
export function playlist(room: string) {
  const key = "aura.music." + room;
  const local = (): Queue =>
    JSON.parse(localStorage.getItem(key) ?? "null") ?? empty;
  return {
    async load(): Promise<Queue> {
      if (!client || isLocalGuest()) return local();
      const { data, error } = await client
        .from("music")
        .select("*")
        .eq("room", room)
        .maybeSingle();
      if (error) throw error;
      return data ?? empty;
    },
    async change(action: string | number) {
      if (!client || isLocalGuest()) {
        const save = () =>
          localStorage.setItem(
            key,
            JSON.stringify(
              updateQueue(local(), action, new Date().toISOString()),
            ),
          );
        return navigator.locks ? navigator.locks.request(key, save) : save();
      }
      const { error } = await client.rpc("playlist", {
        channel_id: room,
        video: typeof action === "string" ? action : null,
        expected: typeof action === "number" ? action : null,
      });
      if (error) throw error;
    },
    watch(refresh: () => void) {
      if (!client || isLocalGuest()) {
        window.addEventListener("storage", refresh);
        return () => window.removeEventListener("storage", refresh);
      }
      const ch = client
        .channel(key)
        .on(
          "postgres_changes",
          {
            schema: "public",
            table: "music",
            event: "*",
            filter: "room=eq." + room,
          },
          refresh,
        )
        .subscribe((s) => {
          if (s === "SUBSCRIBED") refresh();
        });
      return () => {
        void client!.removeChannel(ch);
      };
    },
  };
}
