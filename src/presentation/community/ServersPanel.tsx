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
import {
  Avatar,
  Badge,
  Card,
  Field,
  Input,
  SectionHeader,
  Select,
  cx,
  focusRing,
} from "../ui";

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
    const hint =
      op === "join"
        ? "O convite vale por 24 horas e só pode ser usado uma vez."
        : op === "create"
          ? "Você poderá convidar pessoas e criar canais depois."
          : op === "channel"
            ? "Use um nome curto, como “geral” ou “projetos”."
            : undefined;
    return (
      <form
        className="grid min-w-0 gap-2.5"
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
        <Field label={label} hint={hint}>
          <Input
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
        </Field>
        <Button
          disabled={vm.busy}
          className="w-full sm:w-auto sm:justify-self-start"
        >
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
            <Card className="server-action grid content-start gap-3 bg-[linear-gradient(150deg,rgb(80_91_213/18%),transparent_55%)]">
              <SectionHeader
                icon={Link2}
                title="Entrar em um servidor"
                description="Use o link ou código de convite que alguém compartilhou com você."
              />
              {field("join", "Link ou código de convite")}
            </Card>
          )}
          <Card className="server-action grid content-start gap-3 bg-[linear-gradient(150deg,rgb(87_200_232/14%),transparent_55%)]">
            <SectionHeader
              icon={CirclePlus}
              title="Criar um servidor"
              description="Crie um espaço para reunir pessoas e organizar conversas por canal."
            />
            {field("create", "Nome do servidor")}
          </Card>
        </div>
      )}
      {intent !== "server" &&
        vm.space &&
        vm.myRole &&
        canManageCurrentServer && (
          <section
            className="active-server overflow-hidden rounded-3xl border border-line bg-sidebar"
            key={vm.space.id}
            aria-labelledby="active-server-title"
          >
            <header className="flex min-w-0 flex-wrap items-center gap-3 border-b border-line bg-[linear-gradient(105deg,rgb(80_91_213/28%),rgb(87_200_232/10%))] px-4 py-3.5">
              <Avatar
                name={vm.space.name}
                size="lg"
                decorative
                className="rounded-2xl"
              />
              <div className="min-w-0 flex-1">
                <p className="m-0 text-[11px] font-bold uppercase tracking-[0.08em] text-accent-soft">
                  Servidor atual
                </p>
                <h3
                  id="active-server-title"
                  className="m-0 mt-0.5 truncate text-lg font-extrabold leading-6"
                >
                  {vm.space.name}
                </h3>
              </div>
              <Badge tone="accent">{roleLabel(vm.myRole)}</Badge>
            </header>
            <div className="server-settings-grid grid min-w-0 gap-3 p-3 sm:p-4 min-[820px]:grid-cols-2">
              {vm.canCreateChannel && (
                <Card
                  className="server-action grid content-start gap-3"
                  aria-label="Adicionar canal"
                >
                  <SectionHeader
                    icon={Hash}
                    title="Criar um canal"
                    description="Canais separados ajudam a manter cada conversa no lugar certo."
                  />
                  {field("channel", "Nome do canal", vm.space.id)}
                </Card>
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
            {intent === "manage" &&
              online &&
              vm.canManageRoles &&
              vm.members.length > 0 && (
                <details className="role-section group mx-3 mb-3 overflow-hidden rounded-2xl border border-line bg-chat sm:mx-4 sm:mb-4">
                  <summary
                    className={cx(
                      "flex min-h-11 cursor-pointer list-none items-center gap-2.5 px-3.5 py-2 text-sm font-bold",
                      "motion-safe:transition-colors hover:bg-hover [&::-webkit-details-marker]:hidden",
                      focusRing,
                    )}
                  >
                    <Users
                      size={18}
                      aria-hidden="true"
                      className="text-accent-soft"
                    />
                    Cargos e permissões
                    <Badge className="ml-auto normal-case tracking-normal">
                      {vm.members.length}{" "}
                      {vm.members.length === 1 ? "pessoa" : "pessoas"}
                    </Badge>
                    <ChevronDown
                      size={17}
                      aria-hidden="true"
                      className="text-quiet motion-safe:transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <div className="grid gap-1.5 border-t border-line p-3">
                    {vm.members.map((member) => {
                      const options = assignableRolesFor(vm.myRole);
                      const editable =
                        member.user_id !== user &&
                        member.role !== "owner" &&
                        options.some((opt) => vm.canAssign(member.role, opt));
                      const memberName = vm.name(member.user_id);
                      return (
                        <div
                          className="flex min-w-0 flex-wrap items-center gap-2.5 rounded-2xl border border-line bg-sidebar p-2.5 text-sm"
                          key={member.user_id}
                        >
                          <Avatar name={memberName} size="sm" decorative />
                          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                            <strong className="block truncate text-ink">
                              {memberName}
                            </strong>
                            <span className="text-quiet">
                              {roleLabel(member.role)}
                              {member.user_id === user ? " · você" : ""}
                            </span>
                          </span>
                          {editable && (
                            <Select
                              className="w-auto max-w-full flex-none sm:max-w-44"
                              aria-label={`Cargo de ${memberName}`}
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
                            </Select>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </details>
              )}
            {!vm.canCreateChannel &&
              !(online && vm.canCreateInvite) &&
              !(online && vm.canManageRoles && vm.members.length > 0) && (
                <p className="m-0 flex items-center gap-2 px-4 pb-4 text-sm text-quiet">
                  <Server size={16} aria-hidden="true" />
                  Você não tem permissões de gerenciamento neste servidor.
                </p>
              )}
          </section>
        )}
    </div>
  );
}
