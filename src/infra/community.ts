import {
  initial,
  changeLocal,
  type Directory,
  type RosterEntry,
  type validate,
} from "../domain/community";
import { assignableRoleSchema, type AssignableRole } from "../domain/roles";
import { client, isLocalGuest } from "./container";
const key = "aura1000.directory";
const local = (): Directory => {
  const stored: Directory =
    JSON.parse(localStorage.getItem(key) ?? "null") ?? initial;
  const guestLabel = localStorage.getItem("aura1000.guest-label");
  return {
    ...stored,
    profiles: guestLabel
      ? [
          ...stored.profiles.filter((p) => p.user_id !== "local"),
          { user_id: "local", nickname: guestLabel },
        ]
      : stored.profiles,
    roster:
      stored.roster ??
      stored.spaces
        .filter((s) => s.owner_id === "local")
        .map((s) => ({
          space_id: s.id,
          user_id: "local",
          role: "owner" as const,
        })),
  };
};
export const community = {
  async load(): Promise<Directory> {
    if (!client || isLocalGuest()) return local();
    const [spaces, channels, contacts, profiles, members, roster] =
      await Promise.all(
        ["spaces", "channels", "contacts", "profiles", "members", "roster"].map(
          (table) => client!.from(table).select("*"),
        ),
      );
    for (const r of [spaces, channels, contacts, profiles, members, roster])
      if (r.error) throw r.error;
    const base = members.data?.length ? initial : { spaces: [], channels: [] };
    return {
      spaces: [...base.spaces, ...spaces.data!],
      channels: [...base.channels, ...channels.data!],
      contacts: contacts.data!,
      profiles: profiles.data!,
      roster: (roster.data ?? []) as RosterEntry[],
    };
  },
  async setRole(
    spaceId: string,
    memberId: string,
    nextRole: AssignableRole,
  ): Promise<void> {
    const role = assignableRoleSchema.parse(nextRole);
    if (!client || isLocalGuest()) throw Error("Requer conta online");
    const { error } = await client.rpc("set_member_role", {
      space_id: spaceId,
      member_id: memberId,
      next_role: role,
    });
    if (error) throw error;
  },
  async run(
    user: string,
    input: ReturnType<typeof validate>,
  ): Promise<string | null> {
    if (!client || isLocalGuest()) {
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
    if (!client || isLocalGuest()) {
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
