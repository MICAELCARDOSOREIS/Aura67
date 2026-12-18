import { createContext, useContext } from "react";
import { visiblePresence, type Directory } from "../domain/community";
import { useProfile } from "./useProfile";
type Profiles = Directory["profiles"];
export const Social = createContext<{
  profiles: Profiles;
  calling: boolean;
  start: () => void;
}>({ profiles: [], calling: false, start: () => {} });
export function Avatar({ id, name }: { id: string; name: string }) {
  const profile = useContext(Social).profiles.find((x) => x.user_id === id);
  const status = visiblePresence(profile, id);
  return (
    <span className="avatar" title={status} data-presence={status}>
      {profile?.photo?.startsWith("data:image/jpeg;base64,") ? (
        <img alt="" src={profile.photo} />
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
  const vm = useProfile(user, name, profile, refresh, settings);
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
            if (f) void vm.upload(f);
          }}
        />
      </label>
      <div>
        <strong>{settings ? "Foto e status" : name}</strong>
        <select
          aria-label="Status"
          value={vm.presence}
          onChange={(e) =>
            void vm.save({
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
      {vm.error && <small role="alert">Erro no perfil</small>}
    </div>
  );
}
