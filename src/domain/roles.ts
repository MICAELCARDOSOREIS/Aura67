import { z } from "zod";

export const roles = ["owner", "admin", "moderator", "member"] as const;
export type Role = (typeof roles)[number];

export type Permission =
  | "create_channel"
  | "create_invite"
  | "manage_roles"
  | "moderate_messages"
  | "manage_music"
  | "upload_files";

const matrix: Record<Role, readonly Permission[]> = {
  owner: [
    "create_channel",
    "create_invite",
    "manage_roles",
    "moderate_messages",
    "manage_music",
    "upload_files",
  ],
  admin: [
    "create_channel",
    "create_invite",
    "manage_roles",
    "moderate_messages",
    "manage_music",
    "upload_files",
  ],
  moderator: ["moderate_messages", "manage_music", "upload_files"],
  member: ["manage_music", "upload_files"],
};

const labels: Record<Role, string> = {
  owner: "Proprietário",
  admin: "Administrador",
  moderator: "Moderador",
  member: "Membro",
};

export const roleSchema = z.enum(roles);
export const assignableRoleSchema = z.enum(["admin", "moderator", "member"]);
export type AssignableRole = z.infer<typeof assignableRoleSchema>;

export function can(role: Role | undefined, permission: Permission): boolean {
  return Boolean(role && matrix[role].includes(permission));
}

export function canAssignRole(
  actor: Role | undefined,
  currentTarget: Role | undefined,
  nextRole: Role,
): boolean {
  if (!actor || !currentTarget || nextRole === "owner") return false;
  if (currentTarget === "owner") return false;
  if (actor === "owner") return true;
  if (actor === "admin") {
    return currentTarget !== "admin" && nextRole !== "admin";
  }
  return false;
}

export function assignableRolesFor(actor: Role | undefined): AssignableRole[] {
  if (actor === "owner") return ["admin", "moderator", "member"];
  if (actor === "admin") return ["moderator", "member"];
  return [];
}

export function roleLabel(role: Role): string {
  return labels[role];
}
