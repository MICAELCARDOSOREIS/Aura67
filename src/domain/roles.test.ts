import { describe, expect, it } from "vitest";
import { assignableRolesFor, can, canAssignRole, roleLabel } from "./roles";

describe("cargos e permissões", () => {
  it("aplica a matriz de permissões por cargo", () => {
    expect(can("owner", "create_channel")).toBe(true);
    expect(can("admin", "create_channel")).toBe(true);
    expect(can("admin", "create_invite")).toBe(true);
    expect(can("moderator", "create_channel")).toBe(false);
    expect(can("moderator", "moderate_messages")).toBe(true);
    expect(can("member", "moderate_messages")).toBe(false);
    expect(can("member", "upload_files")).toBe(true);
    expect(can(undefined, "upload_files")).toBe(false);
  });

  it("restringe promoção e rebaixamento pela hierarquia", () => {
    expect(canAssignRole("owner", "member", "admin")).toBe(true);
    expect(canAssignRole("owner", "admin", "moderator")).toBe(true);
    expect(canAssignRole("owner", "member", "owner")).toBe(false);
    expect(canAssignRole("owner", "owner", "admin")).toBe(false);

    expect(canAssignRole("admin", "member", "moderator")).toBe(true);
    expect(canAssignRole("admin", "moderator", "member")).toBe(true);
    expect(canAssignRole("admin", "member", "admin")).toBe(false);
    expect(canAssignRole("admin", "admin", "member")).toBe(false);

    expect(canAssignRole("moderator", "member", "moderator")).toBe(false);
    expect(assignableRolesFor("owner")).toEqual(["admin", "moderator", "member"]);
    expect(assignableRolesFor("admin")).toEqual(["moderator", "member"]);
    expect(assignableRolesFor("member")).toEqual([]);
    expect(roleLabel("moderator")).toBe("Moderador");
  });
});
