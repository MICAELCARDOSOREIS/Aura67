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
import {
  actionNotice,
  friendTarget,
  inviteCode,
  requestFriendNotice,
} from "./communityGuards";
export function useCommunity(user: string) {
  const cache = useQueryClient();
  const [invite, setInvite] = useState<{
    space: string;
    code: string;
    maxUses: number | null;
    expiresInHours: number | null;
  }>();
  const [selected, pick] = useState("");
  const [notice, tell] = useState("");
  const [friendSearch, setFriendSearch] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const { room, select } = useRoom();
  const query = useQuery({
    queryKey: ["directory", user],
    queryFn: community.load,
    refetchInterval: user === "local" ? false : 30000,
  });
  useEffect(() => {
    const timer = window.setTimeout(
      () => setSearchTerm(friendSearch.trim().replace(/^@/, "")),
      180,
    );
    return () => window.clearTimeout(timer);
  }, [friendSearch]);
  const peopleQuery = useQuery({
    queryKey: ["profile-search", user, searchTerm],
    queryFn: () => community.searchPeople(searchTerm),
    enabled: searchTerm.length >= 2,
    staleTime: 15_000,
    retry: false,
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
      options,
    }: {
      op: Action;
      value: string;
      target?: string;
      options?: Parameters<typeof validate>[3];
    }) => community.run(user, validate(op, value, target, options)),
    onMutate: () => tell(""),
    onError: (_, { op }) => {
      if (op !== "profile") tell(actionNotice(op, true));
    },
    onSuccess: async (id, { op, target, options }) => {
      if (op === "invite" && id && target) {
        setInvite({
          space: target,
          code: id,
          maxUses: options?.maxUses ?? null,
          expiresInHours: options?.expiresInHours ?? null,
        });
        return;
      }
      await query.refetch();
      if (id && ["create", "join"].includes(op)) pick(id);
      if (id && op === "channel") select(id);
      if (id && op === "accept") {
        pick("dm");
        select(id);
      }
      if (["leave", "delete"].includes(op)) pick("dm");
      if (op !== "profile") tell(actionNotice(op, false));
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
    invite: invite?.space === space?.id ? invite : undefined,
    searchFriends: {
      value: friendSearch,
      set: setFriendSearch,
      people: peopleQuery.data ?? [],
      loading: peopleQuery.isFetching,
      error: peopleQuery.isError,
      ready: searchTerm.length >= 2,
    },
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
    canRenameSpace:
      space?.id !== "home" && (myRole === "owner" || myRole === "admin"),
    canDeleteSpace: space?.id !== "home" && myRole === "owner",
    canLeaveSpace:
      !!space && space.id !== "home" && myRole !== "owner" && user !== "local",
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
      const id = friendTarget(input);
      const blocked = requestFriendNotice(user, id, data?.contacts);
      if (blocked) return tell(blocked);
      mutation.mutate({ op: "request", value: id }, { onSuccess });
    },
    join: (input: string, onSuccess: () => void) =>
      mutation.mutate({ op: "join", value: inviteCode(input) }, { onSuccess }),
    run: (
      op: Action,
      value = "",
      target?: string,
      callbacks?: { onSuccess?: () => void; onError?: () => void },
      options?: Parameters<typeof validate>[3],
    ) => mutation.mutate({ op, value, target, options }, callbacks),
  };
}
