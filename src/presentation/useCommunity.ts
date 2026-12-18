import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { validate, type Action } from "../domain/community";
import {
  can,
  canAssignRole,
  type AssignableRole,
  type Role,
} from "../domain/roles";
import { community } from "../infra/community";
import { exportWorkspace } from "../infra/export";
import { enablePush, disablePush, pushSupportState } from "../infra/push";
import { useRoom } from "./useChat";
export function useCommunity(user: string) {
  const cache = useQueryClient();
  const [invite, setInvite] = useState<{ space: string; code: string }>();
  const [selected, pick] = useState("");
  const [notice, tell] = useState("");
  const { room, select } = useRoom();
  const query = useQuery({
    queryKey: ["directory", user],
    queryFn: community.load,
    refetchInterval: user === "local" ? false : 30000,
  });
  useEffect(
    () =>
      community.watch(() => {
        void cache.invalidateQueries({ queryKey: ["directory", user] });
      }),
    [cache, user],
  );
  useEffect(() => {
    if (user === "local") return;
    const reconcile = () =>
      navigator.onLine &&
      void cache.invalidateQueries({ queryKey: ["directory", user] });
    window.addEventListener("online", reconcile);
    return () => window.removeEventListener("online", reconcile);
  }, [cache, user]);
  const data = query.data;
  const space =
    data?.spaces.find((s) => s.id === selected) ??
    (selected === "dm" ? undefined : data?.spaces[0]);
  const channels =
    data?.channels.filter((c) => c.space_id === (space?.id ?? null)) ?? [];
  const active = channels.find((c) => c.id === room) ?? channels[0];
  const incoming =
    data?.contacts.filter((c) => c.recipient === user && !c.room) ?? [];
  const name = (id: string) =>
    data?.profiles.find((p) => p.user_id === id)?.nickname ?? id.slice(0, 8);
  function title(id: string) {
    const contact = data?.contacts.find((c) => c.room === id);
    return contact
      ? name(contact.sender === user ? contact.recipient : contact.sender)
      : (data?.channels.find((c) => c.id === id)?.name ?? "");
  }
  const mutation = useMutation({
    mutationFn: ({
      op,
      value,
      target,
    }: {
      op: Action;
      value: string;
      target?: string;
    }) => community.run(user, validate(op, value, target)),
    onMutate: () => tell(""),
    onError: (_, { op }) =>
      tell(op === "join"
        ? "Confira o convite e a conexão. O convite pode ter expirado ou já ter sido usado."
        : "Não foi possível concluir. Confira os dados, permissões e conexão."),
    onSuccess: async (id, { op, target }) => {
      if (op === "invite" && id && target) {
        setInvite({ space: target, code: id });
        return;
      }
      await query.refetch();
      if (id && ["create", "join"].includes(op)) pick(id);
      if (id && op === "channel") select(id);
      if (id && op === "accept") {
        pick("dm");
        select(id);
      }
      tell(
        op === "join"
          ? "Você entrou no servidor."
          : op === "create" ? "Servidor criado."
          : op === "request"
            ? "Pedido enviado."
            : "Alteração salva.",
      );
    },
  });
  const members =
    space && data?.roster
      ? data.roster.filter((r) => r.space_id === space.id)
      : [];
  const myRole: Role | undefined = space
    ? (members.find((r) => r.user_id === user)?.role ??
      (space.owner_id === user ? "owner" : "member"))
    : undefined;
  const roleMutation = useMutation({
    mutationFn: ({
      spaceId,
      memberId,
      nextRole,
    }: {
      spaceId: string;
      memberId: string;
      nextRole: AssignableRole;
    }) => community.setRole(spaceId, memberId, nextRole),
    onMutate: () => tell(""),
    onError: () =>
      tell("Não foi possível alterar o cargo. Confira suas permissões."),
    onSuccess: async () => {
      await query.refetch();
      tell("Cargo atualizado.");
    },
  });
  const task = useMutation({
    mutationFn: async (action: "enable" | "disable" | "json" | "markdown") => {
      if (action === "enable")
        return (await enablePush()) === "granted"
          ? "Notificações ativadas."
          : "Permissão para notificações não concedida.";
      if (action === "disable") {
        await disablePush();
        return "Notificações desativadas.";
      }
      if (!data) throw Error("Dados indisponíveis");
      await exportWorkspace(data, action);
      return "Arquivo gerado.";
    },
    onMutate: () => tell(""),
    onSuccess: (message) => tell(message),
    onError: (_, action) =>
      tell(
        action === "json" || action === "markdown"
          ? "Falha ao ler os canais. Nenhum arquivo foi gerado."
          : "Não foi possível atualizar as notificações. Confira a conexão e as permissões.",
      ),
  });
  const pushState = pushSupportState();
  return {
    invite: invite?.space === space?.id ? invite?.code : undefined,
    pushState,
    task: task.mutate,
    pushAvailable: !["unsupported", "unconfigured"].includes(pushState),
    query,
    space,
    channels,
    active,
    incoming,
    members,
    myRole,
    canCreateChannel: can(myRole, "create_channel"),
    canCreateInvite: can(myRole, "create_invite"),
    canModerate: can(myRole, "moderate_messages"),
    canManageRoles: can(myRole, "manage_roles"),
    canAssign: (targetRole: Role, nextRole: AssignableRole) =>
      canAssignRole(myRole, targetRole, nextRole),
    setRole: (spaceId: string, memberId: string, nextRole: AssignableRole) =>
      roleMutation.mutate({ spaceId, memberId, nextRole }),
    name,
    title,
    notice,
    clearNotice: () => tell(""),
    select,
    pick,
    busy: task.isPending || mutation.isPending || roleMutation.isPending,
    requestFriend: (input: string, onSuccess?: () => void) => {
      const id = input.trim().toLowerCase();
      try {
        validate("request", id);
      } catch {
        return tell("ID inválido. Copie o ID completo na aba Amigos.");
      }
      if (id === user) return tell("Esse é o seu ID. Use o ID de outra pessoa.");
      const contact = data?.contacts.find(c => c.sender === id || c.recipient === id);
      if (contact) return tell(contact.room ? "Vocês já são amigos." :
        contact.sender === user ? "Você já enviou um pedido." : "Você já recebeu um pedido dessa pessoa.");
      mutation.mutate({ op: "request", value: id }, { onSuccess });
    },
    join: (input: string, onSuccess: () => void) =>
      mutation.mutate({ op: "join", value: input.split("#convite=").at(-1)! }, { onSuccess }),
    run: (op: Action, value = "", target?: string) =>
      mutation.mutate({ op, value, target }),
  };
}
