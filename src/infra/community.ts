import {
  initial,
  changeLocal,
  type Directory,
  type validate,
} from "../domain/community";
import { client } from "./container";
const key = "aura1000.directory";
const local = (): Directory =>
  JSON.parse(localStorage.getItem(key) ?? "null") ?? initial;
export const community = {
  async load(): Promise<Directory> {
    if (!client) return local();
    const [spaces, channels, contacts, profiles, members] = await Promise.all(
      ["spaces", "channels", "contacts", "profiles", "members"].map((table) =>
        client!.from(table).select("*"),
      ),
    );
    for (const r of [spaces, channels, contacts, profiles, members])
      if (r.error) throw r.error;
    const base = members.data?.length ? initial : { spaces: [], channels: [] };
    return {
      spaces: [...base.spaces, ...spaces.data!],
      channels: [...base.channels, ...channels.data!],
      contacts: contacts.data!,
      profiles: profiles.data!,
    };
  },
  async run(
    user: string,
    input: ReturnType<typeof validate>,
  ): Promise<string | null> {
    if (!client) {
      const commit = () => {
        const { data, id } = changeLocal(local(), input);
        localStorage.setItem(key, JSON.stringify(data));
        return id;
      };
      return navigator.locks ? navigator.locks.request(key, commit) : commit();
    }
    if (input.operation === "profile") {
      const { error } = await client
        .from("profiles")
        .upsert({ user_id: user, nickname: input.label });
      if (error) throw error;
      return null;
    }
    const { data, error } = await client.rpc("manage_space", input);
    if (error) throw error;
    return data;
  },
  watch(refresh: () => void) {
    if (!client) {
      window.addEventListener("storage", refresh);
      return () => window.removeEventListener("storage", refresh);
    }
    const channel = client
      .channel("directory")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "contacts" },
        refresh,
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "channels" },
        refresh,
      )
      .subscribe((s) => {
        if (s === "SUBSCRIBED") refresh();
      });
    return () => {
      void client!.removeChannel(channel);
    };
  },
};
