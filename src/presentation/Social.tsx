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
  const statusId = `profile-status-${settings ? "settings" : "sidebar"}-${user}`;
  const photoStatusId = `profile-photo-status-${settings ? "settings" : "sidebar"}-${user}`;
  return (
    <div
      className={`min-w-0 gap-3 ${settings ? "grid w-full grid-cols-1 sm:grid-cols-[minmax(0,1fr)_190px]" : "flex flex-wrap items-center max-[800px]:hidden"}`}
    >
      <label
        className={`relative flex cursor-pointer items-center gap-3 rounded-xl transition-colors motion-reduce:transition-none focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#c1c7ff] ${settings ? "min-h-12 border border-line bg-surface-raised px-3 py-2.5 text-sm font-semibold text-ink [@media(hover:hover)]:hover:bg-surface-hover" : ""}`}
        title="Alterar foto de perfil"
      >
        <Avatar id={user} name={name} />
        {settings ? (
          <span className="min-w-0">
            <span className="block">Alterar foto</span>
            <span className="block text-xs font-normal text-muted">Imagem ajustada ao avatar</span>
          </span>
        ) : null}
        <input
          className="sr-only"
          type="file"
          accept="image/*"
          aria-label="Foto de perfil"
          aria-describedby={`${photoStatusId} ${statusId}`}
          disabled={vm.saving}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void vm.upload(f);
            e.currentTarget.value = "";
          }}
        />
      </label>
      <div className={`min-w-0 ${settings ? "grid gap-1.5" : "min-w-[90px]"}`}>
        {settings ? (
          <label className="text-sm font-semibold" htmlFor={`profile-presence-${user}`}>
            Seu status
          </label>
        ) : (
          <strong className="block truncate text-sm">{name}</strong>
        )}
        <select
          className="min-h-10 w-full rounded-lg border border-line bg-canvas px-2.5 text-sm text-ink outline-none focus-visible:border-[#aeb6ff] focus-visible:ring-2 focus-visible:ring-[#aeb6ff]/30"
          aria-label="Status"
          id={`profile-presence-${user}`}
          value={vm.presence}
          disabled={vm.saving}
          aria-describedby={statusId}
          onChange={(e) => void vm.save({ presence: e.target.value })}
        >
          {["Online", "Ausente", "Ocupado", "Invisível"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <div className={`flex min-w-0 flex-wrap items-center gap-2 text-xs ${settings ? "col-span-full" : "basis-full pl-12"}`} hidden={!vm.saving && !vm.error && !vm.saved}>
        <small
          className={vm.error ? "text-danger" : vm.saved ? "text-[#a4e5cd]" : "text-muted"}
          id={statusId}
          role={vm.error ? "alert" : "status"}
          aria-live={vm.error ? "assertive" : "polite"}
        >
          {vm.saving
            ? "Salvando alterações…"
            : vm.error
              ? vm.error
              : vm.saved
                ? vm.savedMessage
                : ""}
        </small>
        {vm.error && (
          <button
            className="min-h-8 rounded-md px-2 font-semibold text-ink underline underline-offset-2 disabled:opacity-50"
            type="button"
            disabled={vm.saving}
            onClick={() => void vm.retry()}
          >
            Tentar novamente
          </button>
        )}
      </div>
      <span id={photoStatusId} className="sr-only">
        A imagem será ajustada para caber no avatar.
      </span>
    </div>
  );
}
