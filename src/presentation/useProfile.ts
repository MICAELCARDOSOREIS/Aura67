import { useEffect, useRef, useState } from "react";
import { community } from "../infra/community";
import type { Profile } from "../domain/community";
export function useProfile(
  user: string,
  name: string,
  profile: Profile | undefined,
  refresh: () => void,
  settings = false,
) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [savedMessage, setSavedMessage] = useState("Alterações salvas.");
  const lastAttempt = useRef<() => Promise<void>>(() => Promise.resolve());
  const presence = profile?.presence ?? "Online";
  useEffect(() => {
    if (settings || user === "local" || !profile || presence === "Invisível")
      return;
    lastAttempt.current = () => save({ presence });
    const tick = () =>
      void community
        .personalize(user, name, { presence, seen: new Date().toISOString() })
        .catch(() => setError("Não foi possível atualizar seu status."));
    tick();
    const timer = setInterval(tick, 40000);
    return () => clearInterval(timer);
  }, [user, name, presence, !!profile, settings]);
  async function save(
    values: Partial<Profile>,
    successMessage = "Status atualizado.",
  ) {
    lastAttempt.current = () => save(values, successMessage);
    setSaving(true);
    setSaved(false);
    setError("");
    try {
      await community.personalize(user, name, values);
      setError("");
      setSaved(true);
      setSavedMessage(successMessage);
      refresh();
    } catch {
      setError("Não foi possível salvar. Verifique a conexão.");
    } finally {
      setSaving(false);
    }
  }
  async function upload(file: File) {
    lastAttempt.current = () => upload(file);
    setSaving(true);
    setSaved(false);
    setError("");
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 144;
      const size = Math.min(bitmap.width, bitmap.height);
      canvas
        .getContext("2d")!
        .drawImage(
          bitmap,
          (bitmap.width - size) / 2,
          (bitmap.height - size) / 2,
          size,
          size,
          0,
          0,
          144,
          144,
        );
      bitmap.close();
      await save({ photo: canvas.toDataURL("image/jpeg", 0.82) }, "Foto atualizada.");
    } catch {
      setError("Não foi possível processar a imagem. Escolha outro arquivo.");
    } finally {
      setSaving(false);
    }
  }
  return {
    presence,
    error,
    loading: saving,
    saving,
    saved,
    savedMessage,
    save,
    upload,
    retry: () => lastAttempt.current(),
  };
}
