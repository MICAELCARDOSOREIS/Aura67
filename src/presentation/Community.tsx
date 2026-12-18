import { Call } from "./Call";
import { Social, Profile } from "./Social";
import {
  useEffect,
  useState,
  useRef,
  type RefObject,
  type ReactNode,
} from "react";
import { motion } from "motion/react";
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
import { ServersPanel } from "./community/ServersPanel";
import { FriendsPanel } from "./community/FriendsPanel";
export function Community({
  user,
  account,
  logout,
  children,
}: {
  user: string;
  logout: () => void;
  account: RefObject<HTMLDialogElement | null>;
  children: (
    id: string,
    title: string,
    nickname: string,
    canModerate: boolean,
    members: { id: string; name: string }[],
    direct: boolean,
    musicOpen: boolean,
    toggleMusic: () => void,
  ) => ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const vm = useCommunity(user);
  const [voice, setVoice] = useState<{ id: string; title: string }>();
  const [sidebar, setSidebar] = useState<HTMLDivElement | null>(null);
  const modal = useRef<HTMLDialogElement>(null);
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
      if (!modal.current?.open) modal.current?.showModal();
      modal.current
        ?.querySelector<HTMLInputElement>("#community-join")
        ?.focus();
    }
    readLink();
    window.addEventListener("hashchange", readLink);
    return () => window.removeEventListener("hashchange", readLink);
  }, [online, data]);
  if (!data)
    return vm.query.isError ? (
      <Button onClick={() => vm.query.refetch()}>
        Erro ao carregar. Tentar novamente
      </Button>
    ) : (
      <p>Carregando canais…</p>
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
          if (vm.active)
            setVoice({ id: vm.active.id, title: vm.title(vm.active.id) });
        },
      }}
    >
      <div className="community-shell">
        <nav className="server-rail" aria-label="Servidores">
          <a
            className="rail-home"
            href="/"
            aria-label="aura67 — início"
            title="aura67"
          >
            <img src="/marca.svg" alt="" width="48" height="48" />
          </a>
          {online && (
            <button
              type="button"
              aria-label="Mensagens diretas"
              title="Mensagens diretas"
              aria-pressed={!vm.space}
              onClick={() => vm.pick("dm")}
            >
              <MessagesSquare />
            </button>
          )}
          <hr />
          {data.spaces.map((s) => (
            <button
              type="button"
              className={s.id === "home" ? "home-space" : undefined}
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
            className="add-space"
            title="Adicionar servidor"
            aria-label="Adicionar servidor"
            aria-haspopup="dialog"
            onClick={() => modal.current?.showModal()}
          >
            <Plus />
          </button>
        </nav>
        <aside className="toolbar" aria-label="Navegação da comunidade">
          <div className="server-picker">
            <Button
              variant="ghost"
              title="Gerenciar comunidade"
              aria-label="Gerenciar comunidade"
              aria-haspopup="dialog"
              onClick={() => modal.current?.showModal()}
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
          <div className="community-heading">
            <button
              aria-expanded={!collapsed}
              aria-controls="channels"
              onClick={() => setCollapsed(!collapsed)}
            >
              <ChevronDown size={15} />
              {vm.space ? "Canais de texto" : "Conversas"}
            </button>
            {vm.canCreateChannel && (
              <button
                title="Adicionar canal"
                aria-label="Adicionar canal"
                onClick={() => {
                  modal.current?.showModal();
                  const field =
                    modal.current?.querySelector<HTMLInputElement>(
                      "#community-channel",
                    );
                  field?.focus();
                }}
              >
                <Plus size={18} />
              </button>
            )}
          </div>
          <nav
            id="channels"
            className="channel-nav"
            aria-label="Canais"
            data-collapsed={collapsed}
          >
            {vm.channels.map((c) => (
              <Button
                variant="ghost"
                key={c.id}
                aria-pressed={vm.active?.id === c.id}
                title={vm.title(c.id)}
                onClick={() => vm.select(c.id)}
              >
                {vm.space ? <Hash size={21} /> : <AtSign size={20} />}
                <span>{vm.title(c.id)}</span>
              </Button>
            ))}
            {online && callsEnabled && (
              <>
                <strong className="voice-heading">Canais de voz</strong>
                {vm.channels.map((c) => (
                  <Button
                    variant="ghost"
                    key={"voice" + c.id}
                    aria-label={"Voz · " + vm.title(c.id)}
                    disabled={!!voice}
                    aria-pressed={voice?.id === c.id}
                    onClick={() =>
                      setVoice({ id: c.id, title: vm.title(c.id) })
                    }
                  >
                    <Volume2 size={19} /> {vm.title(c.id)}
                  </Button>
                ))}
              </>
            )}
          </nav>
          <div className="voice-list" ref={setSidebar} />
          <div className="user-dock">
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
          dialog={modal}
          title="Gerenciar comunidade"
          notice={vm.notice}
          onReset={() => {
            vm.clearNotice();
            setFriendId("");
            setCopyNotice("");
          }}
          sections={[
            {
              label: "Servidores",
              icon: Server,
              content: (
                <ServersPanel
                  vm={vm}
                  user={user}
                  online={online}
                  joinValue={joinValue}
                  setJoinValue={setJoinValue}
                  closeDialog={() => modal.current?.close()}
                />
              ),
            },
            ...(online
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
        <motion.div
          className="community-content"

          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
        >
          {voice && (
            <Call
              nickname={nickname}
              sidebar={sidebar}
              title={voice.title}
              room={voice.id}
              onLeave={() => {
                setVoice(undefined);
                requestAnimationFrame(() =>
                  document
                    .querySelector<HTMLTextAreaElement>(".composer textarea")
                    ?.focus(),
                );
              }}
            />
          )}
          {vm.active ? (
            children(
              vm.active.id,
              vm.title(vm.active.id),
              nickname,
              vm.canModerate,
              members,
              !vm.space,
              musicOpen,
              () => setMusicOpen((open) => !open),
            )
          ) : (
            <div className="welcome">
              <Landscape />
              <h1>Seu espaço começa aqui</h1>
              <p>Crie um servidor ou aceite um convite de amizade.</p>
              <Button onClick={() => modal.current?.showModal()}>
                Abrir comunidade
              </Button>
            </div>
          )}
        </motion.div>
        {vm.active && (
          <MusicQueue room={vm.active.id} user={user} open={musicOpen} />
        )}
      </div>
    </Social.Provider>
  );
}
