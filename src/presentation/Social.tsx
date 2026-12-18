import { createContext, useContext, useEffect, useState } from "react";
import type { Directory } from "../domain/community";
import { community } from "../infra/community";
type Profiles = Directory["profiles"];
export const Social = createContext<{
  profiles: Profiles;
  calling: boolean;
  start: () => void;
}>({ profiles: [], calling: false, start: () => {} });
export function Avatar({ id, name }: { id: string; name: string }) {
  const p = useContext(Social).profiles.find((x) => x.user_id === id);
  const status =
    p?.presence &&
    p.presence !== "Invisível" &&
    (id === "local" || Date.now() - Date.parse(p.seen ?? "") < 90000)
      ? p.presence
      : "Offline";
  return (
    <span className="avatar" title={status} data-presence={status}>
      {p?.photo?.startsWith("data:image/jpeg;base64,") ? (
        <img alt="" src={p.photo} />
      ) : (
        name.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}
export function Profile({
  user,
  name,
  profiles,
  refresh,
  settings = false,
}: {
  user: string;
  name: string;
  profiles: Profiles;
  refresh: () => void;
  settings?: boolean;
}) {
  const profile = profiles.find((p) => p.user_id === user);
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
  async function save(values: Partial<Profiles[number]>) {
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
      const c = document.createElement("canvas");
      c.width = c.height = 144;
      const size = Math.min(bitmap.width, bitmap.height);
      c.getContext("2d")!.drawImage(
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
      await save({ photo: c.toDataURL("image/jpeg", 0.82) });
    } catch {
      setError(true);
    }
  }
  return (
    <div className="profile-options">
      <label title="Alterar foto de perfil">
        <Avatar id={user} name={name} />
        {settings && " Alterar foto"}
        <input
          className="sr-only"
          type="file"
          accept="image/*"
          aria-label="Foto de perfil"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
          }}
        />
      </label>
      <div>
        <strong>{settings ? "Foto e status" : name}</strong>
        <select
          aria-label="Status"
          value={presence}
          onChange={(e) =>
            void save({
              presence: e.target.value,
              seen: new Date().toISOString(),
            })
          }
        >
          {["Online", "Ausente", "Ocupado", "Invisível"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      {error && <small role="alert">Erro no perfil</small>}
    </div>
  );
}
