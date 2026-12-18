import { z } from "zod";
import { rooms } from "./chat";
import type { Role } from "./roles";
export type Space = { id: string; name: string; owner_id: string };
export type Channel = { id: string; name: string; space_id: string | null };
export type RosterEntry = { space_id: string; user_id: string; role: Role };
export type Directory = {
  spaces: Space[];
  channels: Channel[];
  contacts: { sender: string; recipient: string; room: string | null }[];
  profiles: {
    user_id: string;
    nickname: string;
    presence?: string;
    photo?: string;
    seen?: string;
  }[];
  roster?: RosterEntry[];
};
export type Profile = Directory["profiles"][number];
export type Presence = "Online" | "Ausente" | "Ocupado" | "Invisível";
const PRESENCE_WINDOW_MS = 90_000;
export function visiblePresence(
  profile: Profile | undefined,
  id: string,
  now = Date.now(),
): "Online" | "Ausente" | "Ocupado" | "Offline" {
  const presence = profile?.presence as Presence | undefined;
  if (!presence || presence === "Invisível" || !profile) return "Offline";
  if (id === "local") return presence;
  const seen = profile.seen ? Date.parse(profile.seen) : Number.NaN;
  return now - seen < PRESENCE_WINDOW_MS ? presence : "Offline";
}
export const initial: Directory = {
  spaces: [{ id: "home", name: "Início", owner_id: "" }],
  channels: rooms.map((id) => ({ name: id, id, space_id: "home" })),
  contacts: [],
  profiles: [],
  roster: [],
};
export type Action =
  | "create"
  | "channel"
  | "invite"
  | "join"
  | "request"
  | "accept"
  | "decline"
  | "profile";
export function validate(operation: Action, value: string, target?: string) {
  const label = ["create", "channel", "profile"].includes(operation)
    ? z
        .string()
        .trim()
        .min(1)
        .max(operation === "create" ? 48 : 32)
        .parse(value)
    : "";
  const id = ["create", "profile"].includes(operation)
    ? null
    : z.uuid().parse(target ?? value.trim());
  return { operation, label, target: id };
}
export function changeLocal(
  current: Directory,
  action: ReturnType<typeof validate>,
) {
  const data = structuredClone(current);
  const { label, operation, target } = action;
  const id = crypto.randomUUID();
  if (operation === "create") {
    data.spaces.push({ id, name: label, owner_id: "local" });
    data.channels.push({
      id: crypto.randomUUID(),
      space_id: id,
      name: "geral",
    });
  } else if (
    operation === "channel" &&
    data.spaces.some((s) => s.id === target && s.owner_id === "local")
  ) {
    if (data.channels.some((c) => c.name === label && c.space_id === target))
      throw Error("Canal existente");
    data.channels.push({ id, space_id: target, name: label });
  } else if (operation === "profile")
    data.profiles = [
      { ...data.profiles[0], user_id: "local", nickname: label },
    ];
  else throw Error("Requer conta online");
  return { data, id };
}
