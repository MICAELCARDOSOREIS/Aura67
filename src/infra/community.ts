import {
  initial,
  changeLocal,
  type Directory,
  type RosterEntry,
  type validate,
} from "../domain/community";
import { assignableRoleSchema, type AssignableRole } from "../domain/roles";
import { client } from "./container";
const key = "aura1000.directory";
const local = (): Directory => {
  const stored: Directory =
    JSON.parse(localStorage.getItem(key) ?? "null") ?? initial;
  return {
    ...stored,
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
 async personalize(user:string,nickname:string,values:Partial<Directory["profiles"][number]>){
 if(!client){
 const data=local();data.profiles=[{...data.profiles[0],user_id:user,nickname,...values}];localStorage.setItem(key,JSON.stringify(data));return
 }
 const {error}=await client.from("profiles").upsert({user_id:user,nickname,...values});
 if(error)throw error
 },
  async load(): Promise<Directory> {
    if (!client) return local();
    const [spaces, channels, contacts, profiles, members, roster] =
      await Promise.all(
        ["spaces", "channels", "contacts", "profiles", "members", "roster"].map(
          (table) => client!.from(table).select("*"),
        ),
      );
    for (const r of [spaces, channels, contacts, profiles, members, roster])
      if (r.error) throw r.error;
    const { data: { session } } = await client.auth.getSession();
    const user = session?.user;
    const name = user?.user_metadata?.nickname;
    if (user && typeof name === "string" && name.trim() && name.length <= 32 &&
        !profiles.data?.some(p => p.user_id === user.id)) {
      const profile = { user_id: user.id, nickname: name.trim() };
      const { error } = await client.from("profiles").upsert(profile, { ignoreDuplicates: true });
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
