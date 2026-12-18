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
import {
  Avatar,
  Badge,
  EmptyState,
  ErrorState,
  IconButton,
  Skeleton,
  SkeletonRows,
  cx,
  focusRing,
} from "./ui";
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
  const [intent, setIntent] = useState<
    "server" | "channel" | "manage" | "friends"
  >("manage");
  function openDialog(next: typeof intent, focusId?: string) {
    setIntent(next);
    requestAnimationFrame(() => {
      if (!modal.current?.open) modal.current?.showModal();
      if (focusId)
        modal.current?.querySelector<HTMLInputElement>(focusId)?.focus();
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
      <div className="grid min-h-0 flex-1 place-items-center overflow-auto bg-chat p-4">
        <ErrorState
          className="w-full max-w-md"
          title="Erro ao carregar"
          message="Não foi possível carregar seus servidores e canais. Confira a conexão e tente de novo."
          onRetry={() => void vm.query.refetch()}
        />
      </div>
    ) : (
      <div
        aria-busy="true"
        className="flex min-h-0 min-w-0 flex-1 overflow-hidden bg-chat"
      >
        <p className="sr-only" role="status">
          Carregando canais…
        </p>
        <div
          aria-hidden="true"
          className="flex w-[72px] flex-none flex-col items-center gap-2.5 bg-rail py-3 max-[800px]:hidden"
        >
          <Skeleton circle className="size-12" />
          <Skeleton circle className="size-12" />
          <span className="h-px w-8 bg-line" />
          <Skeleton circle className="size-12" />
          <Skeleton circle className="size-12" />
          <Skeleton circle className="size-12" />
        </div>
        <div
          aria-hidden="true"
          className="flex w-[clamp(220px,19vw,264px)] flex-none flex-col gap-3 bg-sidebar p-3 max-[800px]:hidden"
        >
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <SkeletonRows rows={6} label="" />
        </div>
        <div className="min-w-0 flex-1 p-4">
          <SkeletonChannel count={6} />
        </div>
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
      <div className="community-shell flex min-w-0 min-h-0 flex-1 overflow-hidden bg-chat max-[800px]:grid">
        <nav
          className="server-rail flex w-[72px] flex-none flex-col items-center gap-2 overflow-y-auto overflow-x-hidden bg-rail py-3 [scrollbar-width:none] max-[800px]:w-auto max-[800px]:flex-row max-[800px]:overflow-visible max-[800px]:bg-sidebar max-[800px]:px-2 max-[800px]:py-1.5"
          aria-label="Servidores"
        >
          <a
            className={cx(
              "rail-home relative inline-grid size-12 flex-none place-items-center overflow-hidden rounded-full bg-elevated p-0",
              "motion-safe:transition-[background-color,border-radius] motion-safe:duration-150",
              "hover:rounded-2xl hover:bg-accent max-[800px]:size-11",
              vm.space?.id === "home" && "rounded-2xl bg-accent",
              focusRing,
            )}
            href="/"
            aria-label="aura67 — início"
            aria-current={vm.space?.id === "home" ? "page" : undefined}
            title="aura67"
            onClick={(event) => {
              if (
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey ||
                event.button !== 0
              )
                return;
              event.preventDefault();
              setCollapsed(false);
              vm.pick("home");
            }}
          >
            <img
              className="size-full rounded-[inherit] object-cover"
              src="/marca.svg"
              alt=""
              width="48"
              height="48"
            />
          </a>
          {online && (
            <IconButton
              variant="rail"
              className="size-12 max-[800px]:hidden"
              label={
                vm.incoming.length
                  ? `Mensagens diretas (${vm.incoming.length} ${vm.incoming.length === 1 ? "pedido" : "pedidos"} de amizade)`
                  : "Mensagens diretas"
              }
              tooltip="Mensagens diretas"
              badge={vm.incoming.length}
              aria-pressed={!vm.space}
              onClick={() => vm.pick("dm")}
            >
              <MessagesSquare aria-hidden="true" />
            </IconButton>
          )}
          <hr
            aria-hidden="true"
            className="w-8 border-line max-[800px]:hidden"
          />
          {data.spaces.map((s) => (
            <span key={s.id} className="relative flex-none max-[800px]:hidden">
              <span
                aria-hidden="true"
                className={cx(
                  "absolute -left-[18px] top-1/2 w-1 -translate-y-1/2 rounded-full bg-white motion-safe:transition-all",
                  vm.space?.id === s.id ? "h-9" : "h-2 opacity-0",
                )}
              />
              <IconButton
                variant="rail"
                className={cx(
                  "size-12 text-sm font-extrabold tracking-wide",
                  s.id === "home" && "home-space",
                )}
                label={"Servidor " + s.name}
                tooltip={s.name}
                aria-pressed={vm.space?.id === s.id}
                onClick={() => {
                  setCollapsed(false);
                  vm.pick(s.id);
                }}
              >
                {s.id !== "home" && s.name.slice(0, 2).toUpperCase()}
              </IconButton>
            </span>
          ))}
          <IconButton
            variant="rail"
            className="add-space size-12 text-[#4ade80] hover:bg-[#177b50] hover:text-white max-[800px]:hidden"
            label="Adicionar servidor"
            aria-haspopup="dialog"
            onClick={() =>
              openDialog(
                "server",
                online ? "#community-join" : "#community-create",
              )
            }
          >
            <Plus aria-hidden="true" />
          </IconButton>
        </nav>
        <aside
          className="toolbar flex w-[clamp(228px,19vw,268px)] flex-none flex-col rounded-tl-2xl bg-sidebar max-[800px]:contents"
          aria-label="Navegação da comunidade"
        >
          <div className="server-picker aspect-video bg-cover bg-center max-[800px]:aspect-auto">
            <Button
              variant="ghost"
              className="min-h-[52px] w-full justify-between rounded-none px-3.5 text-base font-extrabold text-white [text-shadow:0_1px_3px_#111] hover:bg-black/25"
              title={vm.space ? "Gerenciar comunidade" : "Amigos e conversas"}
              aria-label={
                vm.space ? "Gerenciar comunidade" : "Amigos e conversas"
              }
              aria-haspopup="dialog"
              onClick={() => openDialog(vm.space ? "manage" : "friends")}
            >
              <span className="min-w-0 flex-1 truncate text-left">
                {vm.space?.name ?? "Mensagens diretas"}
              </span>
              {vm.incoming.length > 0 && (
                <Badge tone="live">{vm.incoming.length}</Badge>
              )}
              <ChevronDown size={18} aria-hidden="true" className="flex-none" />
            </Button>
            <select
              className={cx(
                "min-h-11 w-full border-t border-line bg-sidebar px-3 text-sm font-semibold text-ink min-[801px]:hidden",
                focusRing,
              )}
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
                onClick={() => openDialog("manage", "[data-invite-action]")}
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
                onClick={() => openDialog("friends", "#friend-id")}
              >
                Nova conversa
              </Button>
            </div>
          ) : null}
          <div className="community-heading flex items-center justify-between px-1.5 pb-0 pt-3 max-[800px]:hidden">
            <button
              type="button"
              className={cx(
                "flex min-h-11 flex-1 items-center gap-1 rounded-lg px-1 text-xs font-extrabold uppercase tracking-[0.05em] text-faint hover:text-white",
                focusRing,
              )}
              aria-expanded={!collapsed}
              aria-controls="channels"
              onClick={() => setCollapsed(!collapsed)}
            >
              <ChevronDown
                size={15}
                aria-hidden="true"
                className={cx(
                  "motion-safe:transition-transform",
                  collapsed && "-rotate-90",
                )}
              />
              {vm.space ? "Canais de texto" : "Conversas"}
            </button>
            {vm.canCreateChannel && (
              <IconButton
                className="size-11"
                label="Adicionar canal"
                aria-label="Adicionar canal"
                aria-haspopup="dialog"
                onClick={() => openDialog("channel", "#community-channel")}
              >
                <Plus size={19} aria-hidden="true" />
              </IconButton>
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
                className={cx(
                  "group relative min-h-11 justify-start gap-2 border-0 px-2.5 py-1.5 text-[15px] font-medium text-quiet",
                  "aria-pressed:bg-active aria-pressed:font-semibold aria-pressed:text-white",
                  "aria-pressed:shadow-[inset_2px_0_0_var(--color-cyan)]",
                )}
                key={c.id}
                aria-pressed={vm.active?.id === c.id}
                aria-current={vm.active?.id === c.id ? "page" : undefined}
                title={vm.title(c.id)}
                onClick={() => vm.select(c.id)}
              >
                {vm.space ? (
                  <Hash
                    size={20}
                    aria-hidden="true"
                    className="flex-none text-faint group-aria-pressed:text-cyan"
                  />
                ) : (
                  <Avatar name={vm.title(c.id)} size="xs" decorative />
                )}
                <span className="min-w-0 flex-1 truncate text-left">
                  {vm.title(c.id)}
                </span>
              </Button>
            ))}
            {online && callsEnabled && vm.space && (
              <>
                <span className="voice-heading mt-4 flex min-h-8 items-center px-2.5 text-xs font-extrabold uppercase tracking-[0.05em] text-faint">
                  Canais de voz
                </span>
                {vm.channels.map((c) => (
                  <Button
                    variant="ghost"
                    className="group min-h-11 justify-start gap-2 border-0 px-2.5 py-1.5 text-[15px] font-medium text-quiet aria-pressed:bg-active aria-pressed:font-semibold aria-pressed:text-white aria-pressed:shadow-[inset_2px_0_0_var(--color-green)]"
                    key={"voice" + c.id}
                    aria-label={"Voz · " + vm.title(c.id)}
                    disabled={!!voice}
                    aria-pressed={voice?.id === c.id}
                    onClick={() => {
                      vm.select(c.id);
                      setVoice({ id: c.id, title: vm.title(c.id) });
                    }}
                  >
                    <Volume2
                      size={19}
                      aria-hidden="true"
                      className="flex-none text-faint group-aria-pressed:text-[#4ade80]"
                    />
                    <span className="min-w-0 flex-1 truncate text-left">
                      {vm.title(c.id)}
                    </span>
                    {voice?.id === c.id && (
                      <Badge tone="success" pulse>
                        Na chamada
                      </Badge>
                    )}
                  </Button>
                ))}
              </>
            )}
          </nav>
          <div className="voice-list" ref={setSidebar} />
          <div className="user-dock m-2 flex items-center gap-2 rounded-2xl border border-line bg-elevated p-2 shadow-[0_4px_16px_rgb(0_0_0/25%)]">
            <Profile
              user={user}
              name={nickname}
              profiles={data.profiles}
              refresh={() => void vm.query.refetch()}
            />
            <IconButton
              label="Minha conta"
              aria-haspopup="dialog"
              onClick={() => account.current?.showModal()}
            >
              <Settings size={20} aria-hidden="true" />
            </IconButton>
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
                    ? () => openDialog("manage", "[data-invite-action]")
                    : undefined,
                onCreateChannel: vm.canCreateChannel
                  ? () => openDialog("channel", "#community-channel")
                  : undefined,
                composerRef,
              })}
            </div>
          ) : (
            <div className="welcome mx-auto my-auto w-full max-w-2xl overflow-y-auto p-4 sm:p-6">
              <EmptyState
                illustration={<Landscape />}
                title={vm.space ? "Seu espaço começa aqui" : "Suas conversas"}
                description={
                  vm.space
                    ? "Crie um canal ou convide pessoas para começar."
                    : "Escolha uma conversa ao lado ou comece uma nova com um amigo."
                }
                action={
                  <>
                    <Button
                      size="lg"
                      onClick={() =>
                        vm.space
                          ? openDialog("manage")
                          : openDialog("friends", "#friend-id")
                      }
                    >
                      {vm.space ? "Abrir comunidade" : "Nova conversa"}
                    </Button>
                    {vm.space && vm.canCreateChannel && (
                      <Button
                        size="lg"
                        variant="outline"
                        onClick={() =>
                          openDialog("channel", "#community-channel")
                        }
                      >
                        <Plus size={18} aria-hidden="true" />
                        Criar canal
                      </Button>
                    )}
                  </>
                }
              />
            </div>
          )}
        </div>
        {vm.active && (
          <MusicQueue
            room={vm.active.id}
            user={user}
            open={musicOpen}
            onClose={() => {
              setMusicOpen(false);
              requestAnimationFrame(() =>
                document
                  .querySelector<HTMLButtonElement>(".music-toggle")
                  ?.focus(),
              );
            }}
          />
        )}
      </div>
    </Social.Provider>
  );
}
