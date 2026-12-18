import { Call } from "./Call";
import { Social, Profile } from "./Social";
import {
  useEffect,
  useState,
  useRef,
  type RefObject,
  type ReactNode,
} from "react";
import {
  Volume2,
  ChevronDown,
  Server,
  Users,
  Hash,
  AtSign,
  Plus,
  Settings,
  MessagesSquare,
} from "lucide-react";
import { ChannelFinder } from "./ChannelFinder";
import { AccountSettings } from "./AccountSettings";
import { SettingsDialog } from "./SettingsDialog";
import { Landscape } from "./Landscape";
import { Button } from "./button";
import { callsEnabled } from "./features";
import { MusicQueue } from "./Music";
import { useCommunity } from "./useCommunity";
import { SkeletonChannel } from "./loading/SkeletonChannel";
import { ServersPanel } from "./community/ServersPanel";
import { FriendsPanel } from "./community/FriendsPanel";
export type ActiveChannelView = {
  room: string;
  title: string;
  nickname: string;
  canModerate: boolean;
  members: { id: string; name: string }[];
  direct: boolean;
  musicOpen: boolean;
  toggleMusic: () => void;
  onInvite?: () => void;
  onCreateChannel?: () => void;
  composerRef: RefObject<HTMLTextAreaElement | null>;
};

export function Community({
  user,
  account,
  logout,
  children,
}: {
  user: string;
  logout: () => void;
  account: RefObject<HTMLDialogElement | null>;
  children: (view: ActiveChannelView) => ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const vm = useCommunity(user);
  const [voice, setVoice] = useState<{ id: string; title: string }>();
  const [callActive, setCallActive] = useState(false);
  const [sidebar, setSidebar] = useState<HTMLDivElement | null>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const [intent, setIntent] = useState<"server" | "channel" | "manage" | "friends">("manage");
  function openDialog(next: typeof intent, focusId?: string) {
    setIntent(next);
    requestAnimationFrame(() => {
      if (!modal.current?.open) modal.current?.showModal();
      if (focusId)
        modal.current
          ?.querySelector<HTMLInputElement>(focusId)
          ?.focus();
    });
  }
  const [copyNotice, setCopyNotice] = useState("");
  const [friendId, setFriendId] = useState("");
  const { data } = vm.query;
  const online = user !== "local";
  const [joinValue, setJoinValue] = useState("");
  useEffect(() => {
    if (!online || !data) return;
    function readLink() {
      if (!location.hash.startsWith("#convite=")) return;
      setJoinValue(location.hash.slice(9));
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search,
      );
      openDialog("server", "#community-join");
    }
    readLink();
    window.addEventListener("hashchange", readLink);
    return () => window.removeEventListener("hashchange", readLink);
  }, [online, data]);
  useEffect(() => {
    if (voice && !data?.channels.some((channel) => channel.id === voice.id)) {
      setVoice(undefined);
      setCallActive(false);
    }
  }, [voice?.id, data?.channels]);
  if (!data)
    return vm.query.isError ? (
      <Button onClick={() => vm.query.refetch()}>
        Erro ao carregar. Tentar novamente
      </Button>
    ) : (
      <div aria-busy="true">
        <p className="sr-only" role="status">
          Carregando canais…
        </p>
        <SkeletonChannel count={6} />
      </div>
    );
  const nickname =
    data.profiles.find((p) => p.user_id === user)?.nickname ?? "Você";
  const members = [
    { id: user, name: nickname },
    ...vm.members
      .filter((m) => m.user_id !== user)
      .map((m) => ({ id: m.user_id, name: vm.name(m.user_id) })),
  ];
  const contacts = new Set(
    data.contacts.flatMap((c) => [c.sender, c.recipient]),
  );
  const friends = data.contacts.filter((c) => c.room);
  const sent = data.contacts.filter((c) => !c.room && c.sender === user);
  const people = data.profiles.filter(
    (p) => p.user_id !== user && !contacts.has(p.user_id),
  );
  return (
    <Social.Provider
      value={{
        profiles: data.profiles,
        calling: !!voice,
        start: () => {
          if (vm.active) {
            setVoice({ id: vm.active.id, title: vm.title(vm.active.id) });
            setMusicOpen(false);
          }
        },
      }}
    >
      <div className="community-shell flex min-w-0 min-h-0 flex-1 overflow-hidden bg-surface-raised max-[800px]:grid">
        <nav className="server-rail flex w-[72px] flex-none flex-col items-center gap-[9px] overflow-auto bg-canvas py-3 max-[800px]:w-auto max-[800px]:overflow-visible max-[800px]:bg-surface max-[800px]:py-[7px]" aria-label="Servidores">
          <button
            className="rail-home relative grid h-12 w-12 flex-none place-items-center rounded-full bg-surface-raised font-semibold transition-[background-color,border-radius] duration-150 hover:rounded-[15px] hover:bg-accent hover:text-white max-[800px]:h-[38px] max-[800px]:w-[38px]"
            type="button"
            aria-label="aura67 — início"
            title="aura67"
            onClick={() => {
              setCollapsed(false);
              vm.pick("home");
            }}
          >
            <img className="rounded-[inherit]" src="/marca.svg" alt="" width="48" height="48" />
          </button>
          {online && (
            <button
              type="button"
              className="relative grid h-12 w-12 flex-none place-items-center rounded-full bg-surface-raised font-semibold transition-[background-color,border-radius] duration-150 aria-pressed:rounded-[15px] aria-pressed:bg-accent aria-pressed:text-white hover:rounded-[15px] hover:bg-accent hover:text-white max-[800px]:hidden"
              aria-label="Mensagens diretas"
              title="Mensagens diretas"
              aria-pressed={!vm.space}
              onClick={() => vm.pick("dm")}
            >
              <MessagesSquare />
            </button>
          )}
          <hr className="w-8 border border-[#393a40]" />
          {data.spaces.map((s) => (
            <button
              type="button"
              className={`relative grid h-12 w-12 flex-none place-items-center rounded-full bg-surface-raised font-semibold transition-[background-color,border-radius] duration-150 aria-pressed:rounded-[15px] aria-pressed:bg-accent aria-pressed:text-white hover:rounded-[15px] hover:bg-accent hover:text-white max-[800px]:hidden ${s.id === "home" ? "home-space" : ""}`}
              key={s.id}
              aria-pressed={vm.space?.id === s.id}
              aria-label={"Servidor " + s.name}
              title={s.name}
              onClick={() => {
                setCollapsed(false);
                vm.pick(s.id);
              }}
            >
              {s.id !== "home" && s.name.slice(0, 2).toUpperCase()}
            </button>
          ))}
          <button
            className="add-space relative grid h-12 w-12 flex-none place-items-center rounded-full bg-surface-raised font-semibold text-[#36d58d] transition-[background-color,border-radius] duration-150 hover:rounded-[15px] hover:bg-[#177b50] hover:text-white max-[800px]:hidden"
            type="button"
            title="Adicionar servidor"
            aria-label="Adicionar servidor"
            aria-haspopup="dialog"
            onClick={() => openDialog("server")}
          >
            <Plus />
          </button>
        </nav>
        <aside className="toolbar flex w-[clamp(220px,19vw,264px)] flex-none flex-col bg-surface max-[800px]:contents" aria-label="Navegação da comunidade">
          <div className="server-picker aspect-video bg-cover bg-center max-[800px]:aspect-auto">
            <Button
              variant="ghost"
              className="h-[50px] w-full justify-between text-base text-white [text-shadow:0_1px_3px_#111] hover:bg-[#11122455]"
              title={vm.space ? "Gerenciar comunidade" : "Amigos e conversas"}
              aria-label={vm.space ? "Gerenciar comunidade" : "Amigos e conversas"}
              aria-haspopup="dialog"
              onClick={() => openDialog(vm.space ? "manage" : "friends")}
            >
              <span>{vm.space?.name ?? "Mensagens diretas"}</span>
              {vm.incoming.length > 0 && <b>{vm.incoming.length}</b>}
              <ChevronDown size={18} />
            </Button>
            <select
              aria-label="Servidor"
              value={vm.space?.id ?? "dm"}
              onChange={(e) => vm.pick(e.target.value)}
            >
              {data.spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
              {online && <option value="dm">Privadas</option>}
            </select>
          </div>
          <ChannelFinder
            channels={vm.channels.map((c) => ({
              id: c.id,
              name: vm.title(c.id),
            }))}
            direct={!vm.space}
            select={vm.select}
          />
          {vm.space && online && vm.canCreateInvite ? (
            <div className="px-2 pt-2 max-[800px]:hidden">
              <Button
                className="w-full"
                title="Convidar pessoas para esta comunidade"
                aria-haspopup="dialog"
                onClick={() => openDialog("manage")}
              >
                Convidar pessoas
              </Button>
            </div>
          ) : !vm.space && online ? (
            <div className="px-2 pt-2 max-[800px]:hidden">
              <Button
                className="w-full"
                title="Nova conversa"
                aria-haspopup="dialog"
                onClick={() => openDialog("friends")}
              >
                Nova conversa
              </Button>
            </div>
          ) : null}
          <div className="community-heading flex items-center justify-between px-1.5 pb-0 pt-3 max-[800px]:hidden">
              <button
                className="flex min-h-[34px] min-w-[30px] items-center gap-1 text-xs font-bold uppercase tracking-[0.035em] text-quiet hover:text-white"
              aria-expanded={!collapsed}
              aria-controls="channels"
              onClick={() => setCollapsed(!collapsed)}
            >
              <ChevronDown size={15} />
              {vm.space ? "Canais de texto" : "Conversas"}
            </button>
            {vm.canCreateChannel && (
              <button
                className="flex min-h-[34px] min-w-[30px] items-center gap-1 text-xs font-bold uppercase tracking-[0.035em] text-quiet hover:text-white"
                title="Adicionar canal"
                aria-label="Adicionar canal"
                onClick={() => openDialog("channel", "#community-channel")}
              >
                <Plus size={18} />
              </button>
            )}
          </div>
          <nav
            id="channels"
            className={`channel-nav min-h-0 flex-1 flex-col gap-0.5 overflow-auto px-2 py-1 ${collapsed ? "hidden" : "flex"}`}
            aria-label="Canais"
            data-collapsed={collapsed}
            hidden={collapsed}
          >
            {vm.channels.map((c) => (
              <Button
                variant="ghost"
                className="min-h-9 justify-start border-0 px-[9px] py-1 text-base font-medium text-quiet aria-pressed:bg-surface-hover aria-pressed:text-white"
                key={c.id}
                aria-pressed={vm.active?.id === c.id}
                title={vm.title(c.id)}
                onClick={() => vm.select(c.id)}
              >
                {vm.space ? <Hash size={21} /> : <AtSign size={20} />}
                <span>{vm.title(c.id)}</span>
              </Button>
            ))}
            {online && callsEnabled && vm.space && (
              <>
                <span className="voice-heading mt-3 flex items-center gap-1 px-1.5 text-xs font-bold uppercase tracking-[0.035em] text-faint">
                    <ChevronDown size={15} aria-hidden="true" />
                    Canais de voz
                  </span>
                {vm.channels.map((c) => (
                  <Button
                    variant="ghost"
                    className="min-h-9 justify-start border-0 px-[9px] py-1 text-base font-medium text-quiet aria-pressed:bg-surface-hover aria-pressed:text-white"
                    key={"voice" + c.id}
                    aria-label={"Voz · " + vm.title(c.id)}
                    disabled={!!voice}
                    aria-pressed={voice?.id === c.id}
                    onClick={() =>
                      {
                        vm.select(c.id);
                        setVoice({ id: c.id, title: vm.title(c.id) });
                      }
                    }
                  >
                    <Volume2 size={19} /> {vm.title(c.id)}
                  </Button>
                ))}
              </>
            )}
          </nav>
          <div className="voice-list" ref={setSidebar} />
          <div className="user-dock m-2 flex items-center gap-[9px] rounded-xl border border-line bg-[#24252c] p-[7px_8px]">
            <Profile
              user={user}
              name={nickname}
              profiles={data.profiles}
              refresh={() => void vm.query.refetch()}
            />
            <Button
              variant="ghost"
              aria-haspopup="dialog"
              aria-label="Minha conta"
              title="Minha conta"
              onClick={() => account.current?.showModal()}
            >
              <Settings size={20} />
            </Button>
          </div>
        </aside>
        <SettingsDialog
          key={intent}
          dialog={modal}
          title={
            intent === "server"
              ? "Adicionar servidor"
              : intent === "channel"
                ? "Adicionar canal"
                : intent === "friends"
                  ? "Amigos"
                  : "Gerenciar comunidade"
          }
          description={
            intent === "server"
              ? "Entre com um convite ou crie o seu servidor."
              : intent === "channel"
                ? "Crie um canal de texto neste servidor."
                : intent === "friends"
                  ? "Encontre amigos e comece uma conversa."
                  : "Organize o servidor atual, convites e cargos."
          }
          layout={intent === "channel" ? "default" : "wide"}
          notice={vm.notice}
          onReset={() => {
            vm.clearNotice();
            setFriendId("");
            setCopyNotice("");
          }}
          sections={[
            ...(intent !== "friends"
              ? [
                  {
                    label:
                      intent === "server"
                        ? "Servidores"
                        : intent === "channel"
                          ? "Novo canal"
                          : "Comunidade",
              icon: Server,
              content: (
                <ServersPanel
                  intent={intent as "server" | "channel" | "manage"}
                  vm={vm}
                  user={user}
                  online={online}
                  joinValue={joinValue}
                  setJoinValue={setJoinValue}
                  closeDialog={() => modal.current?.close()}
                />
                    ),
                  },
                ]
              : []),
            ...(online && intent !== "server" && intent !== "channel"
              ? [
                  {
                    label: vm.incoming.length
                      ? "Amigos (" + vm.incoming.length + ")"
                      : "Amigos",
                    icon: Users,
                    content: (
                      <FriendsPanel
                        vm={vm}
                        user={user}
                        nickname={nickname}
                        people={people}
                        sent={sent}
                        friends={friends}
                        copyNotice={copyNotice}
                        setCopyNotice={setCopyNotice}
                        friendId={friendId}
                        setFriendId={setFriendId}
                        closeDialog={() => modal.current?.close()}
                      />
                    ),
                  },
                ]
              : []),
          ]}
        />
        <AccountSettings
          personalization={
            <Profile
              settings
              user={user}
              name={nickname}
              profiles={data.profiles}
              refresh={() => void vm.query.refetch()}
            />
          }
          dialog={account}
          vm={vm}
          online={online}
          logout={logout}
          nickname={
            data.profiles.find((p) => p.user_id === user)?.nickname ?? ""
          }
        />
        <div className="community-content flex min-w-0 min-h-0 flex-1 flex-col">
          {(() => {
            const callOnStage = !!voice && vm.active?.id === voice.id;
            return voice ? (
              <Call
                nickname={nickname}
                sidebar={sidebar}
                title={voice.title}
                room={voice.id}
                minimized={callActive && !callOnStage}
                onRestore={() => vm.select(voice.id)}
                onActiveChange={(active) => {
                  setCallActive(active);
                  if (active) setMusicOpen(false);
                }}
                onLeave={() => {
                  setVoice(undefined);
                  setCallActive(false);
                  requestAnimationFrame(() => composerRef.current?.focus());
                }}
              />
            ) : null;
          })()}
          {vm.active ? (
            <div
              className={`min-w-0 min-h-0 flex-1 flex-col ${callActive && voice?.id === vm.active.id ? "hidden" : "flex"}`}
              hidden={callActive && voice?.id === vm.active.id}
            >
              {children({
                room: vm.active.id,
                title: vm.title(vm.active.id),
                nickname,
                canModerate: vm.canModerate,
                members,
                direct: !vm.space,
                musicOpen,
                toggleMusic: () => setMusicOpen((open) => !open),
                onInvite:
                  vm.space && online && vm.canCreateInvite
                    ? () => openDialog("manage")
                    : undefined,
                onCreateChannel: vm.canCreateChannel
                  ? () => openDialog("channel", "#community-channel")
                  : undefined,
                composerRef,
              })}
            </div>
          ) : (
            <div className="welcome mx-auto my-auto max-w-2xl p-6 text-center">
              <Landscape />
              <h1>{vm.space ? "Seu espaço começa aqui" : "Suas conversas"}</h1>
              <p>
                {vm.space
                  ? "Crie um canal ou convide pessoas para começar."
                  : "Escolha uma conversa ao lado ou comece uma nova com um amigo."}
              </p>
              <Button
                onClick={() =>
                  openDialog(vm.space ? "manage" : "friends")
                }
              >
                {vm.space ? "Abrir comunidade" : "Nova conversa"}
              </Button>
            </div>
          )}
        </div>
        {vm.active && (
          <MusicQueue
            room={vm.active.id}
            user={user}
            open={musicOpen}
            onClose={() => setMusicOpen(false)}
          />
        )}
      </div>
    </Social.Provider>
  );
}
