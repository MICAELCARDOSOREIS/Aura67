import { useState, useRef, type RefObject, type ReactNode } from "react";
import { motion } from "motion/react";
import {
  ChevronDown,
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
  const modal = useRef<HTMLDialogElement>(null);
  const [copyNotice, setCopyNotice] = useState("");
  const { data } = vm.query;
  const online = user !== "local";
  function field(op: Action, label: string, target?: string) {
    const id = "community-" + op;
    return (
      <form
        className="community-form"
        onSubmit={(e) => {
          e.preventDefault();
          vm.run(
            op,
            String(new FormData(e.currentTarget).get("value")),
            target,
          );
        }}
      >
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          name="value"
          required
          placeholder={
            op === "join"
              ? "Cole o código do convite"
              : op === "request"
                ? "Cole o ID do seu amigo"
                : label
          }
          autoComplete="off"
          maxLength={
            op === "create" ? 48 : ["join", "request"].includes(op) ? 36 : 32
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
  const people = data.profiles.filter(
    (p) => p.user_id !== user && !contacts.has(p.user_id),
  );
  return (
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
        </nav>
        <div className="user-dock">
          <span className="avatar" aria-hidden="true">
            {nickname.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <strong>{nickname}</strong>
            <small>
              {online ? "Conta conectada" : "Neste navegador"}
            </small>
          </div>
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
          setCopyNotice("");
        }}
        sections={[
          {
            label: "Servidores",
            icon: Server,
            content: (
              <>
                <h3>
                  {online ? "Entrar ou criar um servidor" : "Criar servidor"}
                </h3>
                {online && field("join", "Código de convite")}
                {field("create", "Nome do servidor")}
                {vm.space &&
                  vm.myRole &&
                  (vm.canCreateChannel || vm.canManageRoles) && (
                    <section className="active-server" key={vm.space.id}>
                      <h3>{vm.space.name}</h3>
                      <p>Seu cargo · {roleLabel(vm.myRole)}</p>
                      {vm.canCreateChannel &&
                        field("channel", "Nome do canal", vm.space.id)}
                      {online && vm.canCreateInvite && (
                        <Button
                          disabled={vm.busy}
                          variant="ghost"
                          onClick={() => vm.run("invite", "", vm.space!.id)}
                        >
                          Gerar convite
                        </Button>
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
                      <h3>Adicionar amigos</h3>
                      <p>
                        Compartilhe seu ID ou envie um convite para outra
                        pessoa.
                      </p>
                      <div className="friend-request">
                        <p className="user-id">
                          Seu ID
                          <br />
                          <bdi>{user}</bdi>
                        </p>
                        <Button
                          variant="ghost"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(user);
                              setCopyNotice("ID copiado.");
                            } catch {
                              setCopyNotice("Selecione e copie o ID acima.");
                            }
                          }}
                        >
                          <Copy size={16} />
                          Copiar ID
                        </Button>
                      </div>
                      <p role="status">{copyNotice}</p>
                      {people.length > 0 && (
                        <form
                          className="community-form"
                          onSubmit={(e) => {
                            e.preventDefault();
                            vm.run(
                              "request",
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
                      {field("request", "ID de um amigo")}
                      {vm.incoming.map((c) => (
                        <div className="friend-request" key={c.sender}>
                          <span>
                            {vm.name(c.sender)} · <bdi>{c.sender}</bdi>
                          </span>
                          <Button
                            disabled={vm.busy}
                            onClick={() => vm.run("accept", "", c.sender)}
                          >
                            Aceitar
                          </Button>
                          <Button
                            variant="ghost"
                            disabled={vm.busy}
                            onClick={() => vm.run("decline", "", c.sender)}
                          >
                            Recusar
                          </Button>
                        </div>
                      ))}
                    </>
                  ),
                },
              ]
            : []),
        ]}
      />
      <AccountSettings
        dialog={account}
        vm={vm}
        online={online}
        logout={logout}
        nickname={data.profiles.find((p) => p.user_id === user)?.nickname ?? ""}
      />
      <motion.div
        className="community-content"
        key={vm.active?.id ?? "empty"}
        initial={false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16 }}
      >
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
  );
}
