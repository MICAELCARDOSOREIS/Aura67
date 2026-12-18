import {
  createContext,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
  type TouchEvent as ReactTouchEvent,
} from "react";
import {
  AtSign,
  ChevronDown,
  Hash,
  Link2,
  MessagesSquare,
  Plus,
  Server,
  Settings,
  ShieldCheck,
  TriangleAlert,
  Users,
  Volume2,
  X,
} from "lucide-react";
import { Call } from "./Call";
import { Social, Profile } from "./Social";
import { ChannelFinder } from "./ChannelFinder";
import { AccountSettings } from "./AccountSettings";
import { SettingsDialog } from "./SettingsDialog";
import { Landscape } from "./Landscape";
import { Button } from "./button";
import { callsEnabled } from "./features";
import { MusicQueue } from "./Music";
import { useCommunity } from "./useCommunity";
import { shouldCloseDrawer, shouldOpenDrawer } from "./mobileNavigation";

export { shouldCloseDrawer, shouldOpenDrawer };
import { SkeletonChannel } from "./loading/SkeletonChannel";
import { ServersPanel } from "./community/ServersPanel";
import { FriendsPanel } from "./community/FriendsPanel";
import { ServerDialog } from "./community/ServerDialog";
import { ChannelDialog } from "./community/ChannelDialog";
import {
  ChannelsPanel,
  DangerPanel,
  InvitesPanel,
  MembersPanel,
  RolesPanel,
} from "./community/ManagementPanels";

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
  /** Gaveta de navegação (celular): estado e abertura a partir do cabeçalho. */
  navigationOpen: boolean;
  onOpenNavigation: (trigger: HTMLElement | null) => void;
};

/**
 * A gaveta mora em Community, mas quem mostra o botão "voltar" é o
 * cabeçalho da conversa; o contexto liga os dois sem exigir que quem
 * monta a tela repasse props novas.
 */
export const MobileNavigationContext = createContext<{
  open: boolean;
  openNavigation: (trigger: HTMLElement | null) => void;
} | null>(null);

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
  const [navOpen, setNavOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [navDrag, setNavDrag] = useState<number | null>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const navCloseRef = useRef<HTMLButtonElement>(null);
  const navTriggerRef = useRef<HTMLElement | null>(null);
  const navTouchRef = useRef<{ x: number; y: number } | null>(null);
  const edgeTouchRef = useRef<{ x: number; y: number } | null>(null);
  const [musicOpen, setMusicOpen] = useState(false);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const vm = useCommunity(user);
  const [voice, setVoice] = useState<{ id: string; title: string }>();
  const [callActive, setCallActive] = useState(false);
  const [sidebar, setSidebar] = useState<HTMLDivElement | null>(null);
  const settingsDialog = useRef<HTMLDialogElement>(null);
  const serverDialog = useRef<HTMLDialogElement>(null);
  const channelDialog = useRef<HTMLDialogElement>(null);
  const [settingsIndex, setSettingsIndex] = useState(0);
  const [serverIntent, setServerIntent] = useState<
    "choose" | "create" | "join"
  >("choose");
  const [joinValue, setJoinValue] = useState("");
  const [copyNotice, setCopyNotice] = useState("");
  const [friendId, setFriendId] = useState("");
  const { data } = vm.query;
  const online = user !== "local";

  function openSettings(index = 0) {
    setSettingsIndex(index);
    if (!settingsDialog.current?.open) settingsDialog.current?.showModal();
  }
  function openServerDialog() {
    setServerIntent("choose");
    if (!serverDialog.current?.open) serverDialog.current?.showModal();
  }
  function openChannelDialog() {
    if (!channelDialog.current?.open) channelDialog.current?.showModal();
  }

  // A gaveta só existe até 800px; no desktop rail+sidebar ficam fixos.
  useEffect(() => {
    const query = window.matchMedia("(max-width: 800px)");
    const update = () => {
      setIsMobile(query.matches);
      if (!query.matches) setNavOpen(false);
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  function openNavigation(trigger: HTMLElement | null) {
    navTriggerRef.current =
      trigger ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null);
    setNavOpen(true);
  }
  function closeNavigation(returnFocus = true) {
    setNavOpen(false);
    setNavDrag(null);
    if (returnFocus) {
      requestAnimationFrame(() => navTriggerRef.current?.focus());
    }
  }
  function selectChannel(id: string) {
    vm.select(id);
    if (isMobile) {
      closeNavigation(false);
      requestAnimationFrame(() => composerRef.current?.focus());
    }
  }

  // Ao abrir no celular, o foco vai para o canal atual (ou fechar) e
  // fica preso na gaveta até fechar; Esc fecha e devolve o foco.
  useEffect(() => {
    if (!navOpen || !isMobile) return;
    const current = navRef.current?.querySelector<HTMLElement>(
      '.channel-nav [aria-current="true"]',
    );
    (current ?? navCloseRef.current)?.focus();
  }, [navOpen, isMobile]);

  function navKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!isMobile || !navOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeNavigation();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [
      ...(navRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ) ?? []),
    ].filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function navTouchStart(event: ReactTouchEvent) {
    const touch = event.touches[0];
    navTouchRef.current = { x: touch.clientX, y: touch.clientY };
  }
  function navTouchMove(event: ReactTouchEvent) {
    const start = navTouchRef.current;
    if (!start || !isMobile || !navOpen) return;
    const touch = event.touches[0];
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    // Acompanha o dedo só no gesto horizontal para a esquerda.
    if (deltaX < 0 && Math.abs(deltaX) > Math.abs(deltaY)) {
      setNavDrag(Math.max(deltaX, -320));
    }
  }
  function navTouchEnd(event: ReactTouchEvent) {
    const start = navTouchRef.current;
    navTouchRef.current = null;
    if (!start) return;
    const touch = event.changedTouches[0];
    if (shouldCloseDrawer(touch.clientX - start.x, touch.clientY - start.y)) {
      closeNavigation();
    } else {
      setNavDrag(null);
    }
  }
  function edgeTouchStart(event: ReactTouchEvent) {
    if (!isMobile || navOpen) return;
    const touch = event.touches[0];
    edgeTouchRef.current =
      touch.clientX <= 24 ? { x: touch.clientX, y: touch.clientY } : null;
  }
  function edgeTouchEnd(event: ReactTouchEvent) {
    const start = edgeTouchRef.current;
    edgeTouchRef.current = null;
    if (!start) return;
    const touch = event.changedTouches[0];
    if (
      shouldOpenDrawer(
        start.x,
        touch.clientX - start.x,
        touch.clientY - start.y,
      )
    ) {
      openNavigation(null);
    }
  }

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
      setServerIntent("join");
      if (!serverDialog.current?.open) serverDialog.current?.showModal();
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

  if (!data) {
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
  }

  const nickname =
    data.profiles.find((profile) => profile.user_id === user)?.nickname ??
    "Você";
  const members = [
    { id: user, name: nickname },
    ...vm.members
      .filter((member) => member.user_id !== user)
      .map((member) => ({ id: member.user_id, name: vm.name(member.user_id) })),
  ];
  const friends = data.contacts.filter((contact) => contact.room);
  const sent = data.contacts.filter(
    (contact) => !contact.room && contact.sender === user,
  );
  const textChannels = vm.channels.filter(
    (channel) => (channel.kind ?? "text") === "text",
  );
  const voiceChannels = vm.channels.filter(
    (channel) => channel.kind === "voice",
  );
  const friendSections = online
    ? [
        {
          label: vm.incoming.length
            ? `Amigos (${vm.incoming.length})`
            : "Amigos",
          icon: Users,
          content: (
            <FriendsPanel
              vm={vm}
              user={user}
              nickname={nickname}
              sent={sent}
              friends={friends}
              copyNotice={copyNotice}
              setCopyNotice={setCopyNotice}
              friendId={friendId}
              setFriendId={setFriendId}
              closeDialog={() => settingsDialog.current?.close()}
            />
          ),
        },
      ]
    : [];
  const sections = vm.space
    ? [
        {
          label: "Visão geral",
          icon: Server,
          content: <ServersPanel vm={vm} openServerDialog={openServerDialog} />,
        },
        {
          label: `Membros (${vm.members.length})`,
          icon: Users,
          content: <MembersPanel vm={vm} user={user} />,
        },
        ...(online && vm.canCreateInvite
          ? [
              {
                label: "Convites",
                icon: Link2,
                content: <InvitesPanel vm={vm} />,
              },
            ]
          : []),
        ...(online && vm.canManageRoles
          ? [
              {
                label: "Cargos e permissões",
                icon: ShieldCheck,
                content: <RolesPanel vm={vm} user={user} online={online} />,
              },
            ]
          : []),
        {
          label: "Canais",
          icon: Hash,
          content: (
            <ChannelsPanel
              vm={vm}
              online={online}
              callsEnabled={callsEnabled}
              openChannelDialog={openChannelDialog}
            />
          ),
        },
        ...(vm.canLeaveSpace || vm.canDeleteSpace
          ? [
              {
                label: "Zona de perigo",
                icon: TriangleAlert,
                content: (
                  <DangerPanel
                    vm={vm}
                    onComplete={() => settingsDialog.current?.close()}
                  />
                ),
              },
            ]
          : []),
      ]
    : [
        {
          label: "Servidores",
          icon: Server,
          content: <ServersPanel vm={vm} openServerDialog={openServerDialog} />,
        },
        ...friendSections,
      ];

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
      <MobileNavigationContext.Provider
        value={{ open: navOpen, openNavigation }}
      >
        <div
          className="community-shell flex min-w-0 min-h-0 flex-1 overflow-hidden bg-surface-raised"
          onTouchStart={edgeTouchStart}
          onTouchEnd={edgeTouchEnd}
        >
          {navOpen && isMobile && (
            <button
              type="button"
              className="nav-backdrop"
              aria-label="Fechar navegação"
              tabIndex={-1}
              onClick={() => closeNavigation()}
            />
          )}
          <div
            ref={navRef}
            id="navegacao-comunidade"
            className="mobile-nav flex min-w-0 flex-none"
            data-open={navOpen}
            role={isMobile ? "dialog" : undefined}
            aria-modal={isMobile && navOpen ? true : undefined}
            aria-label={
              isMobile ? "Navegação de servidores e canais" : undefined
            }
            aria-hidden={isMobile && !navOpen ? true : undefined}
            inert={isMobile && !navOpen}
            style={
              navDrag !== null
                ? { transform: `translateX(${navDrag}px)`, transition: "none" }
                : undefined
            }
            onKeyDown={navKeyDown}
            onTouchStart={navTouchStart}
            onTouchMove={navTouchMove}
            onTouchEnd={navTouchEnd}
          >
            <div className="nav-drawer-head hidden max-[800px]:flex">
              <span>Servidores e canais</span>
              <button
                ref={navCloseRef}
                type="button"
                className="nav-drawer-close grid size-12 flex-none place-items-center rounded-xl text-ink hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan"
                aria-label="Fechar navegação"
                onClick={() => closeNavigation()}
              >
                <X size={22} aria-hidden="true" />
              </button>
            </div>
            <div className="nav-drawer-body flex min-h-0 min-w-0 flex-1">
              <nav
                className="server-rail flex w-[72px] flex-none flex-col items-center gap-[9px] overflow-y-auto overflow-x-hidden overscroll-contain bg-canvas py-3 max-[800px]:w-16"
                aria-label="Servidores"
              >
                <button
                  className="rail-home relative grid h-12 w-12 flex-none place-items-center rounded-full bg-surface-raised font-semibold transition-[background-color,border-radius] duration-150 hover:rounded-[15px] hover:bg-accent hover:text-white "
                  type="button"
                  aria-label="aura67 — início"
                  title="aura67"
                  onClick={() => {
                    setCollapsed(false);
                    vm.pick("home");
                  }}
                >
                  <img
                    className="rounded-[inherit]"
                    src="/marca.svg"
                    alt=""
                    width="48"
                    height="48"
                  />
                </button>
                {online && (
                  <button
                    type="button"
                    className="relative grid h-12 w-12 flex-none place-items-center rounded-full bg-surface-raised font-semibold transition-[background-color,border-radius] duration-150 aria-pressed:rounded-[15px] aria-pressed:bg-accent aria-pressed:text-white hover:rounded-[15px] hover:bg-accent hover:text-white"
                    aria-label="Mensagens diretas"
                    title="Mensagens diretas"
                    aria-pressed={!vm.space}
                    onClick={() => vm.pick("dm")}
                  >
                    <MessagesSquare />
                  </button>
                )}
                <hr className="w-8 border border-[#393a40]" />
                {data.spaces.map((space) => (
                  <button
                    type="button"
                    className={`relative grid h-12 w-12 flex-none place-items-center rounded-full bg-surface-raised font-semibold transition-[background-color,border-radius] duration-150 aria-pressed:rounded-[15px] aria-pressed:bg-accent aria-pressed:text-white hover:rounded-[15px] hover:bg-accent hover:text-white ${space.id === "home" ? "home-space" : ""}`}
                    key={space.id}
                    aria-pressed={vm.space?.id === space.id}
                    aria-label={"Servidor " + space.name}
                    title={space.name}
                    onClick={() => {
                      setCollapsed(false);
                      vm.pick(space.id);
                    }}
                  >
                    {space.id !== "home" &&
                      space.name.slice(0, 2).toUpperCase()}
                  </button>
                ))}
                <button
                  className="add-space relative grid h-12 w-12 flex-none place-items-center rounded-full bg-surface-raised font-semibold text-[#36d58d] transition-[background-color,border-radius] duration-150 hover:rounded-[15px] hover:bg-[#177b50] hover:text-white"
                  type="button"
                  title="Adicionar servidor"
                  aria-label="Adicionar servidor"
                  aria-haspopup="dialog"
                  onClick={openServerDialog}
                >
                  <Plus />
                </button>
              </nav>
              <aside
                className="toolbar flex w-[clamp(220px,19vw,264px)] min-w-0 flex-none flex-col bg-surface max-[800px]:w-auto max-[800px]:flex-1"
                aria-label="Navegação da comunidade"
              >
                <div className="server-picker aspect-video bg-cover bg-center max-[800px]:aspect-auto">
                  <Button
                    variant="ghost"
                    className="min-h-[50px] w-full min-w-0 justify-between text-base text-white [text-shadow:0_1px_3px_#111] hover:bg-[#11122455] max-[800px]:min-h-12"
                    title={
                      vm.space ? "Gerenciar comunidade" : "Amigos e conversas"
                    }
                    aria-label={
                      vm.space ? "Gerenciar comunidade" : "Amigos e conversas"
                    }
                    aria-haspopup="dialog"
                    onClick={() => openSettings(vm.space ? 0 : 1)}
                  >
                    <span className="min-w-0 flex-1 truncate text-left">
                      {vm.space?.name ?? "Mensagens diretas"}
                    </span>
                    {vm.incoming.length > 0 && <b>{vm.incoming.length}</b>}
                    <ChevronDown size={18} />
                  </Button>
                  <select
                    aria-label="Servidor"
                    value={vm.space?.id ?? "dm"}
                    onChange={(event) => vm.pick(event.target.value)}
                  >
                    {data.spaces.map((space) => (
                      <option key={space.id} value={space.id}>
                        {space.name}
                      </option>
                    ))}
                    {online && <option value="dm">Privadas</option>}
                  </select>
                </div>
                <ChannelFinder
                  channels={textChannels.map((channel) => ({
                    id: channel.id,
                    name: vm.title(channel.id),
                  }))}
                  direct={!vm.space}
                  select={selectChannel}
                />
                {vm.space && online && vm.canCreateInvite ? (
                  <div className="px-2 pt-2">
                    <Button
                      className="w-full"
                      title="Convidar pessoas para esta comunidade"
                      aria-haspopup="dialog"
                      onClick={() => openSettings(2)}
                    >
                      Convidar pessoas
                    </Button>
                  </div>
                ) : !vm.space && online ? (
                  <div className="px-2 pt-2">
                    <Button
                      className="w-full"
                      title="Nova conversa"
                      aria-haspopup="dialog"
                      onClick={() => openSettings(1)}
                    >
                      Nova conversa
                    </Button>
                  </div>
                ) : null}
                <div className="community-heading flex items-center justify-between px-1.5 pb-0 pt-3">
                  <button
                    className="flex min-h-11 min-w-11 items-center gap-1 rounded-lg px-1 text-xs font-bold uppercase tracking-[0.035em] text-quiet hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan"
                    aria-expanded={!collapsed}
                    aria-controls="channels"
                    onClick={() => setCollapsed(!collapsed)}
                  >
                    <ChevronDown size={15} />
                    {vm.space ? "Canais de texto" : "Conversas"}
                  </button>
                  {vm.canCreateChannel && (
                    <button
                      className="flex min-h-11 min-w-11 items-center gap-1 rounded-lg px-1 text-xs font-bold uppercase tracking-[0.035em] text-quiet hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan"
                      title="Adicionar canal"
                      aria-label="Adicionar canal"
                      onClick={openChannelDialog}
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
                  {textChannels.map((channel) => (
                    <Button
                      variant="ghost"
                      className="min-h-11 min-w-0 justify-start border-0 px-[9px] py-1 text-base font-medium text-quiet aria-pressed:bg-surface-hover aria-pressed:text-white max-[800px]:min-h-12"
                      key={channel.id}
                      aria-pressed={vm.active?.id === channel.id}
                      aria-current={
                        vm.active?.id === channel.id ? "true" : undefined
                      }
                      title={vm.title(channel.id)}
                      onClick={() => selectChannel(channel.id)}
                    >
                      {vm.space ? <Hash size={21} /> : <AtSign size={20} />}
                      <span className="min-w-0 truncate">
                        {vm.title(channel.id)}
                      </span>
                      {vm.active?.id === channel.id && (
                        <span className="sr-only">(canal atual)</span>
                      )}
                    </Button>
                  ))}
                  {voiceChannels.length > 0 && (
                    <>
                      <strong className="voice-heading">Canais de voz</strong>
                      {voiceChannels.map((channel) => (
                        <Button
                          variant="ghost"
                          className="min-h-11 min-w-0 justify-start border-0 px-[9px] py-1 text-base font-medium text-quiet aria-pressed:bg-surface-hover aria-pressed:text-white max-[800px]:min-h-12"
                          key={"voice" + channel.id}
                          aria-label={"Voz · " + vm.title(channel.id)}
                          disabled={!!voice || !online || !callsEnabled}
                          aria-pressed={voice?.id === channel.id}
                          onClick={() => {
                            selectChannel(channel.id);
                            setVoice({
                              id: channel.id,
                              title: vm.title(channel.id),
                            });
                          }}
                        >
                          <Volume2 size={19} />{" "}
                          <span className="min-w-0 truncate">
                            {vm.title(channel.id)}
                          </span>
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
                    className="min-h-11 min-w-11 flex-none max-[800px]:min-h-12 max-[800px]:min-w-12"
                    aria-haspopup="dialog"
                    aria-label="Minha conta"
                    title="Minha conta"
                    onClick={() => account.current?.showModal()}
                  >
                    <Settings size={20} />
                  </Button>
                </div>
              </aside>
            </div>
          </div>
          <SettingsDialog
            dialog={settingsDialog}
            title={
              vm.space ? `Configurações de ${vm.space.name}` : "Comunidade"
            }
            description={
              vm.space
                ? "Organize membros, convites, cargos e canais."
                : "Gerencie servidores e amizades."
            }
            layout="sidebar"
            sections={sections}
            initialIndex={settingsIndex}
            notice={vm.notice}
            onReset={() => {
              vm.clearNotice();
              setFriendId("");
              setCopyNotice("");
            }}
            onDismiss={() => setSettingsIndex(0)}
          />
          <ServerDialog
            dialog={serverDialog}
            online={online}
            vm={vm}
            joinValue={joinValue}
            setJoinValue={setJoinValue}
            intent={serverIntent}
            setIntent={setServerIntent}
          />
          <ChannelDialog
            dialog={channelDialog}
            vm={vm}
            spaceId={vm.space?.id}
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
              data.profiles.find((profile) => profile.user_id === user)
                ?.nickname ?? ""
            }
          />
          <div className="community-content flex min-w-0 min-h-0 flex-1 flex-col">
            {voice && (
              <Call
                nickname={nickname}
                user={user}
                sidebar={sidebar}
                title={voice.title}
                room={voice.id}
                minimized={callActive && vm.active?.id !== voice.id}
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
            )}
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
                      ? () => openSettings(2)
                      : undefined,
                  onCreateChannel: vm.canCreateChannel
                    ? openChannelDialog
                    : undefined,
                  composerRef,
                  navigationOpen: navOpen,
                  onOpenNavigation: openNavigation,
                })}
              </div>
            ) : (
              <div className="welcome mx-auto my-auto max-w-2xl p-6 text-center">
                <Landscape />
                <h1>
                  {vm.space ? "Seu espaço começa aqui" : "Suas conversas"}
                </h1>
                <p>
                  {vm.space
                    ? "Crie um canal ou convide pessoas para começar."
                    : "Escolha uma conversa ao lado ou comece uma nova com um amigo."}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button
                    variant="ghost"
                    className="min-h-12 border border-line min-[801px]:hidden"
                    aria-expanded={navOpen}
                    aria-controls="navegacao-comunidade"
                    onClick={(event) => openNavigation(event.currentTarget)}
                  >
                    Abrir canais
                  </Button>
                  <Button
                    className="min-h-12"
                    onClick={() =>
                      vm.space ? openSettings(0) : openSettings(1)
                    }
                  >
                    {vm.space ? "Abrir comunidade" : "Nova conversa"}
                  </Button>
                </div>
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
      </MobileNavigationContext.Provider>
    </Social.Provider>
  );
}
