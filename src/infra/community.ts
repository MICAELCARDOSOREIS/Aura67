import {
  initial,
  changeLocal,
  type Directory,
  type RosterEntry,
  type validate,
} from "../domain/community";
import { assignableRoleSchema, type AssignableRole } from "../domain/roles";
import { client } from "./container";
import { local as localChat } from "./local";
const key = "aura1000.directory";
const localDirectory = (): Directory => {
  const stored: Directory =
    JSON.parse(localStorage.getItem(key) ?? "null") ?? initial;
  const roster = [...(stored.roster ?? [])];
  for (const space of stored.spaces.filter(
    (item) => item.owner_id === "local",
  )) {
    if (
      !roster.some(
        (entry) => entry.space_id === space.id && entry.user_id === "local",
      )
    ) {
      roster.push({ space_id: space.id, user_id: "local", role: "owner" });
    }
  }
  return {
    ...stored,
    roster,
  };
};
export const community = {
  async personalize(
    user: string,
    nickname: string,
    values: Partial<Directory["profiles"][number]>,
  ) {
    if (!client) {
      const data = localDirectory();
      data.profiles = [
        { ...data.profiles[0], user_id: user, nickname, ...values },
      ];
      localStorage.setItem(key, JSON.stringify(data));
      return;
    }
    const { error } = await client
      .from("profiles")
      .upsert({ user_id: user, nickname, ...values });
    if (error) throw error;
  },
  async load(): Promise<Directory> {
    if (!client) return localDirectory();
    const [spaces, channels, contacts, profiles, members, roster] =
      await Promise.all(
        ["spaces", "channels", "contacts", "profiles", "members", "roster"].map(
          (table) => client!.from(table).select("*"),
        ),
      );
    for (const r of [spaces, channels, contacts, profiles, members, roster])
      if (r.error) throw r.error;
    const {
      data: { session },
    } = await client.auth.getSession();
    const user = session?.user;
    const name = user?.user_metadata?.nickname;
    if (
      user &&
      typeof name === "string" &&
      name.trim() &&
      name.length <= 32 &&
      !profiles.data?.some((p) => p.user_id === user.id)
    ) {
      const profile = { user_id: user.id, nickname: name.trim() };
      const { error } = await client
        .from("profiles")
        .upsert(profile, { ignoreDuplicates: true });
      if (error) throw error;
      profiles.data!.push(profile);
    }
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
    if (!client) throw Error("Requer conta online");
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
    if (!client) {
      const commit = () => {
        const current = localDirectory();
        const rooms =
          input.operation === "delete"
            ? current.channels
                .filter((channel) => channel.space_id === input.target)
                .map((channel) => channel.id)
            : [];
        const { data, id } = changeLocal(current, input);
        return localChat.removeRooms(rooms).then(() => {
          localStorage.setItem(key, JSON.stringify(data));
          return id;
        });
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
    let result;
    if (input.operation === "channel") {
      result = await client.rpc("create_channel", {
        space_id: input.target,
        channel_name: input.label,
        channel_kind: input.channelKind,
        channel_topic: input.topic,
      });
    } else if (input.operation === "invite") {
      result = await client.rpc("create_invite", {
        space_id: input.target,
        invite_max_uses: input.maxUses,
        invite_expires_in_hours: input.expiresInHours,
      });
    } else if (input.operation === "join") {
      result = await client.rpc("join_space", { invite_token: input.target });
    } else if (["rename", "leave", "delete"].includes(input.operation)) {
      result = await client.rpc("manage_community", {
        operation: input.operation,
        space_id: input.target,
        community_name: input.label,
      });
    } else {
      result = await client.rpc("manage_space", {
        operation: input.operation,
        label: input.label,
        target: input.target,
      });
    }
    const { data, error } = result;
    if (error) throw error;
    return data;
  },
  async searchPeople(term: string): Promise<Directory["profiles"]> {
    const search = term.trim().replace(/^@/, "");
    if (search.length < 2) return [];
    if (!client) {
      return localDirectory().profiles.filter((profile) =>
        `${profile.nickname} ${profile.username ?? ""}`
          .toLocaleLowerCase("pt-BR")
          .includes(search.toLocaleLowerCase("pt-BR")),
      );
    }
    const { data, error } = await client.rpc("search_profiles", {
      search_text: search,
    });
    if (error) throw error;
    return data as Directory["profiles"];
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
        { event: "*", schema: "public", table: "channels" },
        refresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "spaces" },
        refresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "roster" },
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
