import { uploadAttachment, downloadAttachment } from "../infra/attachments";
import { drafts } from "../infra/drafts";
import { recordEvent } from "../infra/telemetry";
import { useEffect, useState, useRef } from "react";
import { create } from "zustand";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  chat,
  client,
  watch,
  invalid,
} from "../infra/container";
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
  const [loginPending, setLoginPending] = useState(false);
  const loginPendingRef = useRef(false);
  const cache = useQueryClient();
  useEffect(() => {
    const sub = client?.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_OUT") {
        setMode("login");
        setAddress("");
        tell("");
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
  const [mode, setMode] = useState<"login" | "signup" | "code">("login");
  async function login(form: FormData) {
    const email = String(form.get("email")).trim();
    const password = String(form.get("password") ?? "");
    const nickname = String(form.get("nickname") ?? "").trim();
    if (mode === "signup" && !nickname) return tell("Informe seu nome.");
    if (loginPendingRef.current) return;
    loginPendingRef.current = true;
    setLoginPending(true);
    tell("Enviando…");
    try {
      if (mode !== "code") {
        const { data, error } = mode === "signup"
          ? await client!.auth.signUp({ email, password, options: { data: { nickname } } })
          : await client!.auth.signInWithPassword({ email, password });
        if (error) return tell(error.status === 429 ? "Muitas tentativas. Aguarde e tente novamente."
          : mode === "signup" ? "Cadastro indisponível. Confira a senha ou tente entrar com seu e-mail."
          : "Confira o e-mail e a senha ou entre com um código.");
        if (!data.session) setAddress(email);
        tell("");
        return;
      }
      const result = await client!.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false },
      });
      if (!result.error) setAddress(email);
      tell(
        result.error
          ? result.error.status === 429
            ? "Limite de envio de códigos atingido. Aguarde antes de tentar novamente."
            : "Falha no envio. Confira o cadastro."
          : "Confira o código no seu e-mail.",
      );
    } catch {
      tell("Falha de conexão. Tente novamente.");
    } finally {
      loginPendingRef.current = false;
      setLoginPending(false);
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
    mode,
    switchMode: (next: typeof mode) => {
      setMode(next);
      tell("");
    },
    login,
    loginPending,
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
  const draft = drafts(user, room);
  const [text, edit] = useState(draft.read);
  const sending = useRef(false);
  const [pending, setPending] = useState<Draft>();
  const query = useQuery({
    queryKey: [user, room],
    queryFn: () => chat.history(room),
    refetchInterval: user === "local" ? false : 30000,
    retry: 2,
  });
  useEffect(
    () =>
      watch(room, () => {
        void cache.invalidateQueries({ queryKey: [user, room] });
      }),
    [room, user, cache],
  );
  useEffect(() => {
    if (user === "local") return;
    const reconcile = () => {
      if (navigator.onLine)
        void cache.invalidateQueries({ queryKey: [user, room] });
    };
    window.addEventListener("online", reconcile);
    return () => window.removeEventListener("online", reconcile);
  }, [cache, room, user]);
  const send = useMutation({
    mutationFn: async (d: Draft) => {
      const start = performance.now();
      try {
        await chat.send(d.room, d.body, d.id);
        recordEvent("send_latency", "message_sent", {
          durationMs: performance.now() - start,
          ok: true,
        });
      } catch (err) {
        recordEvent("send_latency", "message_failed", {
          durationMs: performance.now() - start,
          ok: false,
        });
        throw err;
      }
    },
    retry: 1,
    onSettled: () => {
      sending.current = false;
    },
    onSuccess: (_, d) => {
      draft.confirm(d.id);
      edit("");
      setPending(undefined);
      void cache.invalidateQueries({ queryKey: [user, d.room] });
    },
  });
  const upload = useMutation({
    mutationFn: (file: File) =>
      uploadAttachment(room, file, crypto.randomUUID()),
    onSuccess: () => cache.invalidateQueries({ queryKey: [user, room] }),
  });
  const download = useMutation({
    mutationFn: async (file: { object_key: string; filename: string }) => {
      const blob = await downloadAttachment(room, file.object_key);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => chat.remove(id),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: [user, room] });
    },
  });
  function submit() {
    if (!text.trim() || sending.current || send.isPending) return;
    sending.current = true;
    const d = pending ?? draft.prepare(text);
    setPending(d);
    send.mutate(d);
  }
  return {
    query,
    text,
    submit,
    edit: (value: string) => {
      draft.edit(value);
      edit(value);
      setPending(undefined);
      send.reset();
    },
    send,
    upload,
    download,
    remove,
  };
}
