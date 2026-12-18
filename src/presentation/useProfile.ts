import { useEffect, useState } from "react";
import { community } from "../infra/community";
import type { Profile } from "../domain/community";
export function useProfile(
  user: string,
  name: string,
  profile: Profile | undefined,
  refresh: () => void,
  settings = false,
) {
  const [error, setError] = useState(false);
  const presence = profile?.presence ?? "Online";
  useEffect(() => {
    if (settings || user === "local" || !profile || presence === "Invisível")
      return;
    const tick = () =>
      void community
        .personalize(user, name, { presence, seen: new Date().toISOString() })
        .catch(() => setError(true));
    tick();
    const timer = setInterval(tick, 40000);
    return () => clearInterval(timer);
  }, [user, name, presence, !!profile, settings]);
  async function save(values: Partial<Profile>) {
    try {
      await community.personalize(user, name, values);
      setError(false);
      refresh();
    } catch {
      setError(true);
    }
  }
  async function upload(file: File) {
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
      await save({ photo: canvas.toDataURL("image/jpeg", 0.82) });
    } catch {
      setError(true);
    }
  }
  return { presence, error, save, upload };
}
