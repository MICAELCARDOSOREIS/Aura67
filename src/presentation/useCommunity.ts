import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { validate, type Action } from "../domain/community";
import { community } from "../infra/community";
import { useRoom } from "./useChat";
export function useCommunity(user: string) {
  const cache = useQueryClient();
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
    onError: () =>
      tell(
        "Não foi possível concluir. Confira os dados, permissões e conexão.",
      ),
    onSuccess: async (id, { op }) => {
      await query.refetch();
      if (id && ["create", "join"].includes(op)) pick(id);
      if (id && op === "channel") select(id);
      if (id && op === "accept") {
        pick("dm");
        select(id);
      }
      tell(
        op === "invite"
          ? "Convite de uso único, válido por 24 h — " + id
          : op === "request"
            ? "Pedido enviado."
            : "Alteração salva.",
      );
    },
  });
  return {
    query,
    space,
    channels,
    active,
    incoming,
    name,
    title,
    notice,
    select,
    pick,
    busy: mutation.isPending,
    run: (op: Action, value = "", target?: string) =>
      mutation.mutate({ op, value, target }),
  };
}
