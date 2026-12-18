import {Call} from "./Call";
import {Social,Profile} from "./Social";
import { useEffect, useState, useRef, type RefObject, type ReactNode } from "react";
import { motion } from "motion/react";
import {
  Volume2, Share2, Link2, CirclePlus,
  UserPlus, Check, ChevronDown,
  Copy,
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
import { MusicQueue } from "./Music";
import { useCommunity } from "./useCommunity";
import type { Action } from "../domain/community";
import {
  assignableRolesFor,
  roleLabel,
  type AssignableRole,
} from "../domain/roles";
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
 const [voice,setVoice]=useState<{id:string;title:string}>();
 const [sidebar,setSidebar]=useState<HTMLDivElement|null>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const [copyNotice, setCopyNotice] = useState("");
  const [friendId, setFriendId] = useState("");
  async function copyId() {
    try {
      await navigator.clipboard.writeText(user);
      setCopyNotice("ID copiado.");
    } catch {
      setCopyNotice("Selecione o ID acima para copiar.");
    }
  }
  async function shareId() {
    try {
      await navigator.share({ title: "Meu ID no aura67", text: user });
    } catch (error) {
      if ((error as Error).name !== "AbortError") await copyId();
    }
  }
  const { data } = vm.query;
  const online = user !== "local";
  const [joinValue, setJoinValue] = useState("");
  useEffect(() => {
    if (!online || !data) return;
    function readLink() {
      if (!location.hash.startsWith("#convite=")) return;
      setJoinValue(location.hash.slice(9));
      history.replaceState(history.state, "", location.pathname + location.search);
      if (!modal.current?.open) modal.current?.showModal();
      modal.current?.querySelector<HTMLInputElement>("#community-join")?.focus();
    }
    readLink();
    window.addEventListener("hashchange", readLink);
    return () => window.removeEventListener("hashchange", readLink);
  }, [online, data]);
  function field(op: Action, label: string, target?: string) {
    const id = "community-" + op;
    return (
      <form
        className="community-form"
        onSubmit={(e) => {
          e.preventDefault();
          const value = String(new FormData(e.currentTarget).get("value")).trim();
          if (op === "join") {
            vm.join(value, () => {
              setJoinValue("");
              modal.current?.close();
            });
          } else vm.run(op, value, target);
        }}
      >
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          name="value"
          {...(op === "join" ? { value: joinValue, onChange: (e: React.ChangeEvent<HTMLInputElement>) => setJoinValue(e.target.value) } : {})}
          required
          placeholder={
            op === "join"
              ? "Cole o link ou código"
              : op === "request"
                ? "Cole o ID do seu amigo"
                : label
          }
          autoComplete="off"
          maxLength={
            op === "create" ? 48 : op === "join" ? 512 : op === "request" ? 36 : 32
          }
        />
        <Button disabled={vm.busy}>
          {
            (
              {
                create: "Criar",
                join: "Entrar",
                channel: "Adicionar",
                request: "Convidar",
              } as Partial<Record<Action, string>>
            )[op]
          }
        </Button>
      </form>
    );
  }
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
  const friends = data.contacts.filter(c => c.room);
  const sent = data.contacts.filter(c => !c.room && c.sender === user);
  const people = data.profiles.filter(
    (p) => p.user_id !== user && !contacts.has(p.user_id),
  );
  return (
    <Social.Provider value={{profiles:data.profiles,calling:!!voice,start:()=>{if(vm.active)setVoice({id:vm.active.id,title:vm.title(vm.active.id)})}}}>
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
          {online && process.env.NEXT_PUBLIC_CALLS==="true" && <>
 <strong className="voice-heading">Canais de voz</strong>
 {vm.channels.map(c=><Button variant="ghost" key={"voice"+c.id} aria-label={"Voz · "+vm.title(c.id)} disabled={!!voice} aria-pressed={voice?.id===c.id} onClick={()=>setVoice({id:c.id,title:vm.title(c.id)})}><Volume2 size={19}/> {vm.title(c.id)}</Button>)}
 </>}
        </nav>
 <div className="voice-list" ref={setSidebar}/>
        <div className="user-dock">
          <Profile user={user} name={nickname} profiles={data.profiles} refresh={()=>void vm.query.refetch()}/>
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
              <>
                {online && <section className="server-action">
                  <h3><Link2 size={19} />Entrar com convite</h3>
                  {field("join", "Link ou código de convite")}
                </section>}
                <section className="server-action">
                  <h3><CirclePlus size={19} />Criar servidor</h3>
                  {field("create", "Nome do servidor")}
                </section>
                {vm.space &&
                  vm.myRole &&
                  (vm.canCreateChannel || vm.canManageRoles) && (
                    <section className="active-server" key={vm.space.id}>
                      <h3>{vm.space.name}</h3>
                      <p>Seu cargo · {roleLabel(vm.myRole)}</p>
                      {vm.canCreateChannel &&
                        field("channel", "Nome do canal", vm.space.id)}
                      {online && vm.canCreateInvite && (
                        <Invite key={vm.invite ?? "new"} code={vm.invite} name={vm.space.name}
                          busy={vm.busy} generate={() => vm.run("invite", "", vm.space!.id)} />
                      )}
                      {online && vm.canManageRoles && vm.members.length > 0 && (
                        <div className="roster-list">
                          <h4>Cargos do servidor</h4>
                          {vm.members.map((member) => {
                            const options = assignableRolesFor(vm.myRole);
                            const editable =
                              member.user_id !== user &&
                              member.role !== "owner" &&
                              options.some((opt) =>
                                vm.canAssign(member.role, opt),
                              );
                            return (
                              <div
                                className="friend-request"
                                key={member.user_id}
                              >
                                <span>
                                  {vm.name(member.user_id)} ·{" "}
                                  {roleLabel(member.role)}
                                </span>
                                {editable && (
                                  <select
                                    aria-label={`Cargo de ${vm.name(member.user_id)}`}
                                    value={member.role}
                                    disabled={vm.busy}
                                    onChange={(e) =>
                                      vm.setRole(
                                        vm.space!.id,
                                        member.user_id,
                                        e.target.value as AssignableRole,
                                      )
                                    }
                                  >
                                    {options.map((role) => (
                                      <option key={role} value={role}>
                                        {roleLabel(role)}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  )}
              </>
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
                    <>
                      <section className="friend-pass" aria-label="Seu perfil">
                        <div className="pass-head">
                          <span className="avatar" aria-hidden="true">{Array.from(nickname)[0]?.toUpperCase()}</span>
                          <div><strong dir="auto">{nickname}</strong><p>Seu ID de amizade</p></div>
                        </div>
                        <div className="pass-body">
                          <bdi>{user}</bdi>
                          <div className="pass-actions">
                            <Button variant="ghost" onClick={copyId}>
                              {copyNotice === "ID copiado." ? <Check size={16} /> : <Copy size={16} />}
                              Copiar ID
                            </Button>
                            {typeof navigator.share === "function" &&
                              <Button variant="ghost" onClick={shareId}><Share2 size={16} />Compartilhar</Button>}
                          </div>
                          <p role="status">{copyNotice}</p>
                        </div>
                      </section>
                      {vm.incoming.length > 0 && <h3>Pedidos recebidos ({vm.incoming.length})</h3>}
                      {vm.incoming.map(c => (
                        <div className="friend-request" key={c.sender}>
                          <span><strong>{vm.name(c.sender)}</strong> · {c.sender.slice(0, 8)}</span>
                          <Button disabled={vm.busy} onClick={() => vm.run("accept", "", c.sender)}>Aceitar</Button>
                          <Button variant="ghost" disabled={vm.busy} onClick={() => vm.run("decline", "", c.sender)}>Recusar</Button>
                        </div>
                      ))}
                      <h3 className="friends-title"><UserPlus size={19} />Adicionar amigos</h3>
                      <form className="community-form" onSubmit={event => {
                        event.preventDefault();
                        vm.requestFriend(friendId, () => setFriendId(""));
                      }}>
                        <label htmlFor="friend-id">ID de um amigo</label>
                        <input id="friend-id" value={friendId} autoComplete="off" spellCheck={false}
                          placeholder="Cole o ID recebido" required
                          onChange={event => { setFriendId(event.target.value); vm.clearNotice(); }} />
                        <Button disabled={vm.busy || !friendId.trim()}>Enviar pedido</Button>
                      </form>
                      {people.length > 0 && (
                        <form
                          className="community-form"
                          onSubmit={(e) => {
                            e.preventDefault();
                            vm.requestFriend(
                              String(
                                new FormData(e.currentTarget).get("person"),
                              ),
                            );
                          }}
                        >
                          <label htmlFor="friend-name">
                            Convidar por apelido
                          </label>
                          <select
                            id="friend-name"
                            name="person"
                            required
                            defaultValue=""
                          >
                            <option value="">Escolha uma pessoa</option>
                            {people.map((p) => (
                              <option value={p.user_id} key={p.user_id}>
                                {p.nickname} · {p.user_id.slice(0, 8)}
                              </option>
                            ))}
                          </select>
                          <Button disabled={vm.busy}>Convidar</Button>
                        </form>
                      )}
                      {sent.length > 0 && <h3>Pedidos enviados ({sent.length})</h3>}
                      {sent.map(c => <div key={c.recipient} className="friend-line">
                        <span>{vm.name(c.recipient)}</span><small>Aguardando resposta</small>
                      </div>)}
                      {friends.length > 0 && <h3>Seus amigos ({friends.length})</h3>}
                      {friends.map(c => {
                        const name = vm.name(c.sender === user ? c.recipient : c.sender);
                        return <div key={c.room} className="friend-line">
                          <span>{name}</span>
                          <Button variant="ghost" aria-label={"Conversar com " + name} onClick={() => {
                            vm.pick("dm");
                            vm.select(c.room!);
                            modal.current?.close();
                          }}><MessagesSquare size={16} />Conversar</Button>
                        </div>;
                      })}
                    </>
                  ),
                },
              ]
            : []),
        ]}
      />
      <AccountSettings
        personalization={<Profile settings user={user} name={nickname} profiles={data.profiles} refresh={()=>void vm.query.refetch()}/>}
        dialog={account}
        vm={vm}
        online={online}
        logout={logout}
        nickname={data.profiles.find((p) => p.user_id === user)?.nickname ?? ""}
      />
      <motion.div
        className="community-content"

        initial={false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16 }}
      >
        {voice && <Call nickname={nickname} sidebar={sidebar} title={voice.title} room={voice.id} onLeave={()=>{setVoice(undefined);requestAnimationFrame(()=>document.querySelector<HTMLTextAreaElement>(".composer textarea")?.focus())}}/>}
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
    </div></Social.Provider>
  );
}

function Invite({ code, name, busy, generate }: {
  code?: string; name: string; busy: boolean; generate: () => void;
}) {
  const [status, setStatus] = useState("");
  const web = ["http:", "https:"].includes(location.protocol) && !("__TAURI_INTERNALS__" in window) && location.hostname !== "tauri.localhost";
  const value = web ? location.origin + "/#convite=" + code : code ?? "";
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus(web ? "Link copiado." : "Código copiado.");
    } catch {
      setStatus("Selecione o convite acima e copie manualmente.");
    }
  }
  async function share() {
    try {
      await navigator.share({ title: name, text: "Entre no servidor " + name + " no aura67" +
        (web ? "" : " com o código " + code), ...(web ? { url: value } : {}) });
    } catch (error) {
      if ((error as Error).name !== "AbortError") await copy();
    }
  }
  return <section className="server-action invite-tools">
    <h3><Users size={19} />Convidar pessoas</h3>
    <p>Cada convite vale por 24 horas e só pode ser usado uma vez.</p>
    {code && <input readOnly aria-label="Convite gerado" value={value}
      onFocus={e => e.currentTarget.select()} />}
    <div>
      {code && <Button onClick={copy}><Copy size={16} />{web ? "Copiar link" : "Copiar código"}</Button>}
      {code && typeof navigator.share === "function" &&
        <Button variant="ghost" onClick={share}><Share2 size={16} />Compartilhar</Button>}
      <Button disabled={busy} variant={code ? "ghost" : "default"} onClick={generate}>
        {code ? "Novo convite" : "Gerar convite"}
      </Button>
    </div>
    {status && <p role="status">{status}</p>}
  </section>;
}
