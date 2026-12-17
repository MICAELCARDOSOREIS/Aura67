import { useEffect, useState } from "react";
import { create } from "zustand";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { chat, client, watch, invalid } from "../infra/container";
import type { Draft } from "../domain/chat";
export const useRoom = create<{
  room: Draft["room"];
  select: (room: Draft["room"]) => void;
}>((set) => ({ room: "geral", select: (room) => set({ room }) }));
export function useAccount() {
  const [user, set] = useState<string | null | undefined>(
    client ? undefined : "local",
  );
  const [address, setAddress] = useState("");
  const [notice, tell] = useState("");
  const cache = useQueryClient();
  useEffect(() => {
    const sub = client?.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_OUT") {
        cache.clear();
        try {
          for (const k of Object.keys(sessionStorage))
            if (k.startsWith("aura.draft.")) sessionStorage.removeItem(k);
        } catch {}
      }
      set(s?.user.id ?? null);
    });
    return () => sub?.data.subscription.unsubscribe();
  }, [cache]);
  async function login(email: string) {
    tell("Enviando…");
    try {
      const result = await client!.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: true },
      });
      if (!result.error) setAddress(email);
      tell(
        result.error
          ? "Falha no envio. Confira o cadastro."
          : "Confira o código no seu e-mail.",
      );
    } catch {
      tell("Falha de conexão. Tente novamente.");
    }
  }
  async function verify(token: string) {
    try {
      const { error } = await client!.auth.verifyOtp({
        email: address,
        token,
        type: "email",
      });
      if (error) return tell("Código inválido ou expirado.");
      setAddress("");
      tell("");
    } catch {
      tell("Falha de conexão. Tente novamente.");
    }
  }
  return {
    user,
    login,
    verify,
    address,
    reset: () => {
      setAddress("");
      tell("");
    },
    notice,
    invalid,
    logout: async () => {
      const result = await client?.auth.signOut({ scope: "local" });
      if (result?.error) tell("Falha ao sair.");
    },
  };
}
export function useChat(user: string, room: Draft["room"]) {
  const cache = useQueryClient();
  const key = "aura.draft." + user + "." + room;
  const [text, edit] = useState(() => {
    try {
      return sessionStorage.getItem(key) ?? "";
    } catch {
      return "";
    }
  });
  useEffect(() => {
    try {
      edit(sessionStorage.getItem(key) ?? "");
    } catch {
      edit("");
    }
    setPending(undefined);
  }, [key]);
  function persist(value: string) {
    try {
      if (value) sessionStorage.setItem(key, value);
      else sessionStorage.removeItem(key);
    } catch {
      /* Armazenamento desativado */
    }
  }
  const [pending, setPending] = useState<Draft>();
  const query = useQuery({
    queryKey: [user, room],
    queryFn: () => chat.history(room),
    refetchInterval: user === "local" ? false : 30000,
    refetchOnReconnect: true,
    retry: 2,
  });
  useEffect(
    () =>
      watch(room, () => {
        void cache.invalidateQueries({ queryKey: [user, room] });
      }),
    [room, user, cache],
  );
  const send = useMutation({
    mutationFn: (d: Draft) => chat.send(d.room, d.body, d.id),
    retry: 1,
    onSuccess: (_, d) => {
      persist("");
      edit("");
      setPending(undefined);
      void cache.invalidateQueries({ queryKey: [user, d.room] });
    },
  });
  function submit() {
    if (!text.trim() || send.isPending) return;
    const d = pending ?? { id: crypto.randomUUID(), room, body: text };
    setPending(d);
    send.mutate(d);
  }
  return {
    query,
    text,
    submit,
    edit: (value: string) => {
      persist(value);
      edit(value);
      setPending(undefined);
      send.reset();
    },
    send,
  };
}
