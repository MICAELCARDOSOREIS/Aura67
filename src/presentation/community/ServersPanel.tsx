import {
  ChevronDown,
  CirclePlus,
  Hash,
  Link2,
  Server,
  Users,
} from "lucide-react";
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
  intent = "manage",
  vm,
  user,
  online,
  joinValue,
  setJoinValue,
  closeDialog,
}: {
  intent?: "server" | "channel" | "manage";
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
        className="my-2 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2 max-[520px]:grid-cols-1"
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
        <label className="col-span-full text-sm text-muted" htmlFor={id}>
          {label}
        </label>
        <input
          className="min-h-11 min-w-0 max-w-full rounded-[10px] border border-[#828592] bg-canvas px-2.5 text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c1c7ff]"
          id={id}
          name="value"
          type="text"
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
          autoCapitalize="off"
          spellCheck={false}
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
  const canManageCurrentServer =
    vm.canCreateChannel ||
    (online && vm.canCreateInvite) ||
    (online && vm.canManageRoles && vm.members.length > 0);
  return (
    <div className="grid min-w-0 gap-5">
      {intent !== "channel" && (
      <div
        className="server-actions-grid grid min-w-0 gap-3 min-[820px]:grid-cols-2"
        role="group"
        aria-label="Entrar ou criar um servidor"
      >
        {online && (
          <section className="server-action min-w-0 border-[#45485b] bg-[linear-gradient(145deg,#262832,var(--color-surface))]">
            <h3>
              <Link2 className="text-[#b8beff]" size={19} />
              Entrar em um servidor
            </h3>
            <p className="m-0 -mt-1 mb-3 text-sm leading-5 text-muted">
              Use o link ou código de convite que alguém compartilhou com você.
            </p>
            {field("join", "Link ou código de convite")}
          </section>
        )}
        <section className="server-action min-w-0 border-[#45485b] bg-[linear-gradient(145deg,#262832,var(--color-surface))]">
          <h3>
            <CirclePlus className="text-[#77d8ba]" size={19} />
            Criar um servidor
          </h3>
          <p className="m-0 -mt-1 mb-3 text-sm leading-5 text-muted">
            Crie um espaço para reunir pessoas e organizar conversas por canal.
          </p>
          {field("create", "Nome do servidor")}
        </section>
      </div>
      )}
      {intent !== "server" && vm.space && vm.myRole && canManageCurrentServer && (
        <section
          className="active-server rounded-2xl border border-line bg-surface"
          key={vm.space.id}
          aria-labelledby="active-server-title"
        >
          <header className="flex min-w-0 items-center gap-3 border-b border-line bg-[linear-gradient(105deg,#292b3b,var(--color-surface))] px-4 py-3.5">
            <span
              className="grid size-10 flex-none place-items-center rounded-xl border border-[#555a86] bg-[#363955] text-[#c3c8ff]"
              aria-hidden="true"
            >
              <Server size={19} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="m-0 text-[11px] font-bold uppercase tracking-[0.08em] text-[#c1c7ff]">
                Servidor atual
              </p>
              <h3
                id="active-server-title"
                className="m-0 mt-0.5 truncate text-base font-bold"
              >
                {vm.space.name}
              </h3>
            </div>
            <span className="flex-none rounded-full border border-line bg-surface-raised px-2.5 py-1 text-xs font-semibold text-muted">
              {roleLabel(vm.myRole)}
            </span>
          </header>
          <div className="server-settings-grid grid min-w-0 gap-3 p-3 sm:p-4 min-[820px]:grid-cols-2">
            {vm.canCreateChannel && (
              <section
                className="server-action min-w-0 p-3.5"
                aria-label="Adicionar canal"
              >
                <h3>
                  <Hash className="text-[#b8beff]" size={17} />
                  Criar um canal
                </h3>
                <p className="m-0 -mt-1 mb-3 text-sm leading-5 text-muted">
                  Canais separados ajudam a manter cada conversa no lugar certo.
                </p>
                {field("channel", "Nome do canal", vm.space.id)}
              </section>
            )}
            {intent === "manage" && online && vm.canCreateInvite && (
              <Invite
                key={vm.invite ?? "new"}
                code={vm.invite}
                name={vm.space.name}
                busy={vm.busy}
                generate={() => vm.run("invite", "", vm.space!.id)}
              />
            )}
          </div>
          {intent === "manage" && online && vm.canManageRoles && vm.members.length > 0 && (
            <details className="role-section mx-3 mb-3 rounded-xl border border-line bg-surface-raised sm:mx-4 sm:mb-4">
              <summary className="group flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm font-semibold">
                <Users size={17} className="text-[#b8beff]" />
                Cargos e permissões
                <span className="ml-auto text-xs font-normal text-muted">
                  {vm.members.length}{" "}
                  {vm.members.length === 1 ? "pessoa" : "pessoas"}
                </span>
                <ChevronDown
                  size={16}
                  className="text-muted transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="grid gap-1.5 border-t border-line p-3">
                {vm.members.map((member) => {
                  const options = assignableRolesFor(vm.myRole);
                  const editable =
                    member.user_id !== user &&
                    member.role !== "owner" &&
                    options.some((opt) => vm.canAssign(member.role, opt));
                  return (
                    <div
                      className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-line bg-surface p-2.5 text-sm text-muted"
                      key={member.user_id}
                    >
                      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                        {vm.name(member.user_id)} · {roleLabel(member.role)}
                      </span>
                      {editable && (
                        <select
                          className="min-h-9 max-w-36 flex-none rounded-lg border border-line bg-canvas px-2 text-ink"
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
            </details>
          )}
        </section>
      )}
    </div>
  );
}
