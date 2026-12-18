import { CirclePlus, Link2 } from "lucide-react";
import { Button } from "../button";
import type { useCommunity } from "../useCommunity";
import type { Action } from "../../domain/community";
import {
  assignableRolesFor,
  roleLabel,
  type AssignableRole,
} from "../../domain/roles";
import { Invite } from "./Invite";

export function ServersPanel({
  vm,
  user,
  online,
  joinValue,
  setJoinValue,
  closeDialog,
}: {
  vm: ReturnType<typeof useCommunity>;
  user: string;
  online: boolean;
  joinValue: string;
  setJoinValue: (value: string) => void;
  closeDialog: () => void;
}) {
  function field(op: Action, label: string, target?: string) {
    const id = "community-" + op;
    return (
      <form
        className="community-form"
        onSubmit={(e) => {
          e.preventDefault();
          const value = String(
            new FormData(e.currentTarget).get("value"),
          ).trim();
          if (op === "join") {
            vm.join(value, () => {
              setJoinValue("");
              closeDialog();
            });
          } else vm.run(op, value, target);
        }}
      >
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          name="value"
          {...(op === "join"
            ? {
                value: joinValue,
                onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                  setJoinValue(e.target.value),
              }
            : {})}
          required
          placeholder={
            op === "join"
              ? "Cole o link ou código"
              : op === "request"
                ? "Cole o ID do seu amigo"
                : label
          }
          autoComplete="off"
          maxLength={
            op === "create"
              ? 48
              : op === "join"
                ? 512
                : op === "request"
                  ? 36
                  : 32
          }
        />
        <Button disabled={vm.busy}>
          {
            (
              {
                create: "Criar",
                join: "Entrar",
                channel: "Adicionar",
                request: "Convidar",
              } as Partial<Record<Action, string>>
            )[op]
          }
        </Button>
      </form>
    );
  }
  return (
    <>
      {online && (
        <section className="server-action">
          <h3>
            <Link2 size={19} />
            Entrar com convite
          </h3>
          {field("join", "Link ou código de convite")}
        </section>
      )}
      <section className="server-action">
        <h3>
          <CirclePlus size={19} />
          Criar servidor
        </h3>
        {field("create", "Nome do servidor")}
      </section>
      {vm.space && vm.myRole && (vm.canCreateChannel || vm.canManageRoles) && (
        <section className="active-server" key={vm.space.id}>
          <h3>{vm.space.name}</h3>
          <p>Seu cargo · {roleLabel(vm.myRole)}</p>
          {vm.canCreateChannel &&
            field("channel", "Nome do canal", vm.space.id)}
          {online && vm.canCreateInvite && (
            <Invite
              key={vm.invite ?? "new"}
              code={vm.invite}
              name={vm.space.name}
              busy={vm.busy}
              generate={() => vm.run("invite", "", vm.space!.id)}
            />
          )}
          {online && vm.canManageRoles && vm.members.length > 0 && (
            <div className="roster-list">
              <h4>Cargos do servidor</h4>
              {vm.members.map((member) => {
                const options = assignableRolesFor(vm.myRole);
                const editable =
                  member.user_id !== user &&
                  member.role !== "owner" &&
                  options.some((opt) => vm.canAssign(member.role, opt));
                return (
                  <div className="friend-request" key={member.user_id}>
                    <span>
                      {vm.name(member.user_id)} · {roleLabel(member.role)}
                    </span>
                    {editable && (
                      <select
                        aria-label={`Cargo de ${vm.name(member.user_id)}`}
                        value={member.role}
                        disabled={vm.busy}
                        onChange={(e) =>
                          vm.setRole(
                            vm.space!.id,
                            member.user_id,
                            e.target.value as AssignableRole,
                          )
                        }
                      >
                        {options.map((role) => (
                          <option key={role} value={role}>
                            {roleLabel(role)}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </>
  );
}
