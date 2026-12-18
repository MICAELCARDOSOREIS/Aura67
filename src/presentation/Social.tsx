import { createContext, useContext, useEffect, useRef } from "react";
import { Camera, Check } from "lucide-react";
import { visiblePresence, type Directory } from "../domain/community";
import { useProfile } from "./useProfile";
import {
  Avatar as UiAvatar,
  Field,
  Notice,
  Select,
  StatusDot,
  cx,
  focusRing,
  type Presence,
} from "./ui";
type Profiles = Directory["profiles"];
export const Social = createContext<{
  profiles: Profiles;
  calling: boolean;
  start: () => void;
}>({ profiles: [], calling: false, start: () => {} });

const PRESENCE_OPTIONS: Presence[] = [
  "Online",
  "Ausente",
  "Ocupado",
  "Invisível",
];

/** Avatar do usuário com foto (se houver) e ponto de presença. */
export function Avatar({
  id,
  name,
  size = "md",
  speaking = false,
}: {
  id: string;
  name: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  speaking?: boolean;
}) {
  const profile = useContext(Social).profiles.find((x) => x.user_id === id);
  const status = visiblePresence(profile, id);
  return (
    <UiAvatar
      name={name}
      size={size}
      status={status}
      speaking={speaking}
      src={
        profile?.photo?.startsWith("data:image/jpeg;base64,")
          ? profile.photo
          : undefined
      }
    />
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
  const presence = vm.presence as Presence;
  const presenceMenu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const menu = presenceMenu.current;
    if (!menu) return;
    function onToggle(event: Event) {
      if ((event as ToggleEvent).newState !== "open") return;
      menu
        ?.querySelector<HTMLButtonElement>(
          '[role="menuitemradio"][aria-checked="true"], [role="menuitemradio"]',
        )
        ?.focus();
    }
    menu.addEventListener("toggle", onToggle);
    return () => menu.removeEventListener("toggle", onToggle);
  }, [settings]);
  return (
    <div
      className={cx(
        "min-w-0 gap-3",
        settings
          ? "grid w-full grid-cols-1 sm:grid-cols-[minmax(0,1fr)_190px]"
          : "flex flex-1 flex-wrap items-center max-[800px]:hidden",
      )}
    >
      <label
        className={cx(
          "group relative flex min-h-11 min-w-11 cursor-pointer items-center gap-3 rounded-xl max-[640px]:min-h-12",
          "motion-safe:transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-cyan",
          !settings && "justify-center",
          settings &&
            "border border-line bg-elevated px-3 py-2.5 text-sm font-semibold text-ink hover:bg-hover",
        )}
        title="Alterar foto de perfil"
      >
        <span className="relative flex-none">
          <Avatar id={user} name={name} size={settings ? "lg" : "md"} />
          <span
            aria-hidden="true"
            className="absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full bg-accent text-white opacity-0 ring-2 ring-sidebar motion-safe:transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 max-[640px]:size-6 max-[640px]:opacity-100"
          >
            <Camera size={11} />
          </span>
        </span>
        {settings ? (
          <span className="min-w-0">
            <span className="block">Alterar foto</span>
            <span className="block text-xs font-normal text-quiet">
              Imagem ajustada ao avatar
            </span>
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
      <div
        className={cx(
          "min-w-0",
          settings ? "grid gap-1.5" : "min-w-[90px] flex-1",
        )}
      >
        {settings ? (
          <Field label="Seu status">
            <Select
              aria-label="Status"
              className="max-[640px]:min-h-12 max-[640px]:text-base"
              id={`profile-presence-${user}`}
              value={vm.presence}
              disabled={vm.saving}
              aria-describedby={statusId}
              onChange={(e) => void vm.save({ presence: e.target.value })}
            >
              {PRESENCE_OPTIONS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
        ) : (
          <>
            <strong className="block truncate text-sm leading-5" dir="auto">
              {name}
            </strong>
            <button
              type="button"
              className={cx(
                "flex min-h-11 w-full items-center gap-1.5 rounded-lg px-1.5 text-left text-[13px] text-quiet max-[640px]:min-h-12 max-[640px]:text-sm",
                "motion-safe:transition-colors hover:bg-hover hover:text-white disabled:opacity-50",
                focusRing,
              )}
              aria-label={"Status: " + vm.presence + ". Alterar status"}
              aria-haspopup="menu"
              title="Alterar status"
              disabled={vm.saving}
              popoverTarget={`presence-menu-${user}`}
            >
              <StatusDot status={presence} className="ring-0" />
              <span className="truncate">{vm.presence}</span>
            </button>
            <div
              ref={presenceMenu}
              id={`presence-menu-${user}`}
              popover="auto"
              role="menu"
              aria-label="Alterar status"
              className={cx(
                "presence-menu w-56 rounded-2xl border border-line bg-sidebar p-1.5 shadow-[var(--shadow-pop)]",
                "max-[640px]:inset-x-0 max-[640px]:top-auto max-[640px]:bottom-0 max-[640px]:m-0 max-[640px]:w-full max-[640px]:max-w-none",
                "max-[640px]:rounded-t-3xl max-[640px]:rounded-b-none max-[640px]:border-x-0 max-[640px]:border-b-0 max-[640px]:p-3",
                "max-[640px]:pb-[max(12px,env(safe-area-inset-bottom))]",
              )}
              onKeyDown={(event) => {
                const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
                if (!keys.includes(event.key)) return;
                const items = Array.from(
                  event.currentTarget.querySelectorAll<HTMLButtonElement>(
                    '[role="menuitemradio"]:not(:disabled)',
                  ),
                );
                if (!items.length) return;
                event.preventDefault();
                const current = items.indexOf(
                  document.activeElement as HTMLButtonElement,
                );
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? items.length - 1
                      : event.key === "ArrowDown"
                        ? (current + 1) % items.length
                        : (current - 1 + items.length) % items.length;
                items[next]?.focus();
              }}
            >
              {PRESENCE_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  role="menuitemradio"
                  aria-checked={vm.presence === option}
                  disabled={vm.saving}
                  className={cx(
                    "flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-sm text-muted max-[640px]:min-h-12 max-[640px]:text-[15px]",
                    "motion-safe:transition-colors hover:bg-accent hover:text-white",
                    "aria-checked:bg-hover aria-checked:font-semibold aria-checked:text-white disabled:opacity-50",
                    focusRing,
                  )}
                  onClick={(e) => {
                    void vm.save({ presence: option });
                    e.currentTarget
                      .closest<HTMLElement>("[popover]")
                      ?.hidePopover();
                  }}
                >
                  <StatusDot status={option} className="ring-0" />
                  {option}
                  {vm.presence === option && (
                    <Check className="ml-auto" size={16} aria-hidden="true" />
                  )}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <div
        hidden={!vm.saving && !vm.error && !vm.saved}
        className={cx("min-w-0", settings ? "col-span-full" : "basis-full")}
      >
        <Notice
          tone={vm.error ? "error" : vm.saved ? "success" : "info"}
          action={
            vm.error ? (
              <button
                className={cx(
                  "min-h-11 rounded-lg px-2 font-semibold underline underline-offset-2 disabled:opacity-50 max-[640px]:min-h-12",
                  focusRing,
                )}
                type="button"
                disabled={vm.saving}
                onClick={() => void vm.retry()}
              >
                Tentar novamente
              </button>
            ) : undefined
          }
        >
          <span id={statusId}>
            {vm.saving
              ? "Salvando alterações…"
              : vm.error
                ? vm.error
                : vm.savedMessage}
          </span>
        </Notice>
      </div>
      <span id={photoStatusId} className="sr-only">
        A imagem será ajustada para caber no avatar.
      </span>
    </div>
  );
}
