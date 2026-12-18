import { useState } from "react";
import {
  Hash,
  Link2,
  ShieldCheck,
  TriangleAlert,
  Users,
  Volume2,
} from "lucide-react";
import { Button } from "../button";
import type { useCommunity } from "../useCommunity";
import {
  assignableRolesFor,
  roleLabel,
  type AssignableRole,
} from "../../domain/roles";
import { Invite } from "./Invite";
import { ConfirmDialog } from "../ui";

type CommunityVm = ReturnType<typeof useCommunity>;

export function MembersPanel({ vm, user }: { vm: CommunityVm; user: string }) {
  return (
    <section
      className="grid min-w-0 gap-3"
      aria-labelledby="community-members-title"
    >
      <header>
        <h3 id="community-members-title" className="m-0 text-lg font-semibold">
          Membros
        </h3>
        <p className="mb-0 mt-1 text-sm text-muted">
          {vm.members.length}{" "}
          {vm.members.length === 1 ? "pessoa participa" : "pessoas participam"}{" "}
          desta comunidade.
        </p>
      </header>
      {vm.members.length ? (
        <ul className="m-0 grid list-none gap-2 p-0">
          {vm.members.map((member) => (
            <li
              className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3"
              key={member.user_id}
            >
              <span
                className="grid size-10 flex-none place-items-center rounded-full bg-[#363955] font-semibold text-white"
                aria-hidden="true"
              >
                {Array.from(vm.name(member.user_id))[0]?.toUpperCase() ?? "?"}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium" dir="auto">
                {vm.name(member.user_id)}
                {member.user_id === user ? " · Você" : ""}
              </span>
              <span className="flex-none text-sm text-muted max-[640px]:ml-auto">
                {roleLabel(member.role)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 rounded-xl border border-dashed border-line p-4 text-sm text-muted">
          A lista de membros não está disponível neste espaço.
        </p>
      )}
    </section>
  );
}

export function InvitesPanel({ vm }: { vm: CommunityVm }) {
  const [maxUses, setMaxUses] = useState("");
  const [expiresInHours, setExpiresInHours] = useState("");
  if (!vm.space) return null;
  const parsedMax = maxUses === "" ? null : Number(maxUses);
  const parsedExpiry = expiresInHours === "" ? null : Number(expiresInHours);

  return (
    <section
      className="grid min-w-0 gap-4"
      aria-labelledby="community-invites-title"
    >
      <header>
        <h3 id="community-invites-title" className="m-0 text-lg font-semibold">
          Convites
        </h3>
        <p className="mb-0 mt-1 text-sm text-muted">
          Gere um link para convidar pessoas. Por padrão, ele não expira e não
          tem limite de usos.
        </p>
      </header>
      <details className="role-section rounded-xl border border-line bg-surface">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm font-semibold max-[640px]:min-h-12">
          <Link2 size={17} aria-hidden="true" /> Opções avançadas
        </summary>
        <div className="grid gap-3 border-t border-line p-3 sm:grid-cols-2">
          <label
            className="grid gap-1 text-sm font-medium"
            htmlFor="invite-max-uses"
          >
            Limite de usos{" "}
            <span className="font-normal text-muted">opcional</span>
            <input
              id="invite-max-uses"
              className="min-h-11 w-full min-w-0 rounded-lg border border-line bg-canvas px-3 text-ink max-[640px]:min-h-12 max-[640px]:text-base"
              type="number"
              inputMode="numeric"
              min={1}
              max={1000}
              value={maxUses}
              onChange={(event) => setMaxUses(event.target.value)}
              placeholder="Sem limite"
            />
          </label>
          <label
            className="grid gap-1 text-sm font-medium"
            htmlFor="invite-expires-hours"
          >
            Validade em horas{" "}
            <span className="font-normal text-muted">opcional</span>
            <input
              id="invite-expires-hours"
              className="min-h-11 w-full min-w-0 rounded-lg border border-line bg-canvas px-3 text-ink max-[640px]:min-h-12 max-[640px]:text-base"
              type="number"
              inputMode="numeric"
              min={1}
              max={8760}
              value={expiresInHours}
              onChange={(event) => setExpiresInHours(event.target.value)}
              placeholder="Sem expiração"
            />
          </label>
        </div>
      </details>
      <Invite
        key={vm.invite?.code ?? "new"}
        code={vm.invite?.code}
        name={vm.space.name}
        busy={vm.busy}
        maxUses={vm.invite ? vm.invite.maxUses : parsedMax}
        expiresInHours={vm.invite ? vm.invite.expiresInHours : parsedExpiry}
        generate={() =>
          vm.run("invite", "", vm.space!.id, undefined, {
            maxUses: parsedMax,
            expiresInHours: parsedExpiry,
          })
        }
      />
    </section>
  );
}

export function RolesPanel({
  vm,
  user,
  online,
}: {
  vm: CommunityVm;
  user: string;
  online: boolean;
}) {
  const options = assignableRolesFor(vm.myRole);
  return (
    <section
      className="grid min-w-0 gap-3"
      aria-labelledby="community-roles-title"
    >
      <header>
        <h3
          id="community-roles-title"
          className="m-0 flex items-center gap-2 text-lg font-semibold"
        >
          <ShieldCheck size={19} aria-hidden="true" />
          Cargos e permissões
        </h3>
        <p className="mb-0 mt-1 text-sm text-muted">
          Proprietários e administradores podem atribuir cargos conforme a
          hierarquia da comunidade.
        </p>
      </header>
      {vm.members.map((member) => {
        const editable =
          online &&
          vm.canManageRoles &&
          member.user_id !== user &&
          member.role !== "owner" &&
          options.some((role) => vm.canAssign(member.role, role));
        return (
          <div
            className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3 max-[640px]:flex-wrap"
            key={member.user_id}
          >
            <span
              className="min-w-0 flex-1 truncate max-[640px]:basis-full"
              dir="auto"
            >
              {vm.name(member.user_id)}
            </span>
            {editable ? (
              <select
                className="min-h-11 max-w-48 rounded-lg border border-line bg-canvas px-2 text-ink max-[640px]:min-h-12 max-[640px]:w-full max-[640px]:max-w-none max-[640px]:text-base"
                aria-label={`Cargo de ${vm.name(member.user_id)}`}
                value={member.role}
                disabled={vm.busy}
                onChange={(event) =>
                  vm.setRole(
                    vm.space!.id,
                    member.user_id,
                    event.target.value as AssignableRole,
                  )
                }
              >
                {options.map((role) => (
                  <option key={role} value={role}>
                    {roleLabel(role)}
                  </option>
                ))}
              </select>
            ) : (
              <span className="flex-none text-sm text-muted max-[640px]:ml-auto">
                {roleLabel(member.role)}
              </span>
            )}
          </div>
        );
      })}
    </section>
  );
}

export function ChannelsPanel({
  vm,
  online,
  callsEnabled,
  openChannelDialog,
}: {
  vm: CommunityVm;
  online: boolean;
  callsEnabled: boolean;
  openChannelDialog: () => void;
}) {
  return (
    <section
      className="grid min-w-0 gap-3"
      aria-labelledby="community-channels-title"
    >
      <header className="flex flex-wrap items-start justify-between gap-3 max-[640px]:flex-col max-[640px]:items-stretch">
        <div>
          <h3
            id="community-channels-title"
            className="m-0 text-lg font-semibold"
          >
            Canais
          </h3>
          <p className="mb-0 mt-1 text-sm text-muted">
            Canais de texto e voz desta comunidade.
          </p>
        </div>
        {vm.canCreateChannel && vm.space && (
          <Button
            className="max-[640px]:min-h-12 max-[640px]:w-full"
            onClick={openChannelDialog}
          >
            <Hash size={16} aria-hidden="true" />
            Novo canal
          </Button>
        )}
      </header>
      {vm.channels.length ? (
        <ul className="m-0 grid list-none gap-2 p-0">
          {vm.channels.map((channel) => {
            const voice = channel.kind === "voice";
            return (
              <li
                className="flex min-w-0 items-start gap-3 rounded-xl border border-line bg-surface p-3"
                key={channel.id}
              >
                <span className="mt-0.5 text-[#b8beff]" aria-hidden="true">
                  {voice ? <Volume2 size={18} /> : <Hash size={18} />}
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block break-words" dir="auto">
                    {channel.name}
                  </strong>
                  <span className="text-xs text-muted">
                    {voice ? "Voz" : "Texto"}
                    {voice && (!online || !callsEnabled)
                      ? " · chamada indisponível"
                      : ""}
                  </span>
                  {channel.topic && (
                    <span className="mt-1 block break-words text-sm text-muted">
                      {channel.topic}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="m-0 rounded-xl border border-dashed border-line p-4 text-sm text-muted">
          Nenhum canal disponível.
        </p>
      )}
    </section>
  );
}

export function DangerPanel({
  vm,
  onComplete,
}: {
  vm: CommunityVm;
  onComplete: () => void;
}) {
  const [confirming, setConfirming] = useState<"leave" | "delete" | null>(null);
  if (!vm.space || (!vm.canLeaveSpace && !vm.canDeleteSpace)) return null;
  return (
    <section
      className="grid min-w-0 gap-3 rounded-2xl border border-[#723b45] bg-[#24191d] p-4"
      aria-labelledby="community-danger-title"
    >
      <h3
        id="community-danger-title"
        className="m-0 flex items-center gap-2 text-lg font-semibold text-[#ffc2c9]"
      >
        <TriangleAlert size={19} aria-hidden="true" /> Zona de perigo
      </h3>
      {vm.canLeaveSpace && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#654149] pb-3">
          <span className="min-w-0 flex-1 text-sm max-[640px]:basis-full">
            Você deixará de ver os canais desta comunidade.
          </span>
          <Button
            variant="ghost"
            className="border border-[#8a4a55] text-[#ffc2c9] max-[640px]:min-h-12 max-[640px]:w-full"
            disabled={vm.busy}
            onClick={() => setConfirming("leave")}
          >
            Sair da comunidade
          </Button>
        </div>
      )}
      {vm.canDeleteSpace && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="min-w-0 flex-1 text-sm max-[640px]:basis-full">
            A comunidade e suas conversas serão excluídas permanentemente.
          </span>
          <Button
            variant="ghost"
            className="border border-[#8a4a55] bg-[#48232b] text-[#ffc2c9] max-[640px]:min-h-12 max-[640px]:w-full"
            disabled={vm.busy}
            onClick={() => setConfirming("delete")}
          >
            Excluir comunidade
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={confirming !== null}
        title={
          confirming === "delete"
            ? "Excluir esta comunidade?"
            : "Sair desta comunidade?"
        }
        description={
          confirming === "delete"
            ? `“${vm.space.name}” e suas mensagens serão excluídas permanentemente. Não dá para desfazer.`
            : `Você deixará de ver os canais de “${vm.space.name}”. Para voltar, precisará de um novo convite.`
        }
        confirmLabel={confirming === "delete" ? "Excluir" : "Sair"}
        busy={vm.busy}
        onClose={() => setConfirming(null)}
        onConfirm={() => {
          if (confirming) {
            vm.run(confirming, "", vm.space!.id, { onSuccess: onComplete });
          }
          setConfirming(null);
        }}
      />
    </section>
  );
}
