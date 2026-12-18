import { useRef, type ReactNode } from "react";
import { motion } from "motion/react";
import { Hash, Music2, Gamepad2, SlidersHorizontal } from "lucide-react";
import { Button } from "./button";
import { useCommunity } from "./useCommunity";
import type { Action } from "../domain/community";
export function Community({
  user,
  children,
}: {
  user: string;
  children: (id: string, title: string, nickname: string) => ReactNode;
}) {
  const vm = useCommunity(user);
  const modal = useRef<HTMLDialogElement>(null);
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
          placeholder={"Digite " + label.toLocaleLowerCase("pt-BR")}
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
                profile: "Salvar",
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
  return (
    <div className="community-shell">
      <aside className="toolbar" aria-label="Navegação da comunidade">
        <div className="community-heading">
          <span>ESPAÇOS E CANAIS</span>
        </div>
        <div className="server-picker">
          <label htmlFor="active-space">Servidor</label>
          <select
            id="active-space"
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
        <nav className="channel-nav" aria-label="Canais">
          {vm.channels.map((c) => {
            const Icon =
              c.name === "jogos"
                ? Gamepad2
                : c.name === "música"
                  ? Music2
                  : Hash;
            return (
              <Button
                variant="ghost"
                key={c.id}
                aria-pressed={vm.active?.id === c.id}
                onClick={() => vm.select(c.id)}
              >
                <Icon size={16} />
                {vm.title(c.id)}
              </Button>
            );
          })}
        </nav>
        <Button
          variant="ghost"
          aria-label="Gerenciar comunidade"
          onClick={() => modal.current?.showModal()}
        >
          <SlidersHorizontal size={19} />
          <span>Comunidade</span>
          {vm.incoming.length || null}
        </Button>
      </aside>
      <dialog
        className="community-dialog"
        ref={modal}
        aria-labelledby="community-dialog-title"
      >
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">Espaço compartilhado</p>
            <h2 id="community-dialog-title">Gerenciar comunidade</h2>
          </div>
          <Button variant="ghost" onClick={() => modal.current?.close()}>
            Fechar
          </Button>
        </div>
        <p className="community-notice" role="status">
          {vm.notice}
        </p>
        <h3>Seu perfil</h3>
        {field("profile", "Seu apelido")}
        <h3>Servidores</h3>
        {field("create", "Nome do servidor")}
        {vm.space?.owner_id === user && (
          <>
            <h3>{vm.space.name} · Proprietário</h3>
            {field("channel", "Nome do canal", vm.space.id)}
            {online && (
              <Button
                disabled={vm.busy}
                variant="ghost"
                onClick={() => vm.run("invite", "", vm.space!.id)}
              >
                Gerar convite
              </Button>
            )}
          </>
        )}
        {online && (
          <>
            {field("join", "Código de convite")}
            <h3>Amigos</h3>
            <p className="user-id">
              Seu ID · <bdi>{user}</bdi>
            </p>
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
        )}
      </dialog>
      <motion.div
        className="community-content"
        key={vm.active?.id ?? "empty"}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16 }}
      >
        {vm.active ? (
          children(
            vm.active.id,
            vm.title(vm.active.id),
            data.profiles.find((p) => p.user_id === user)?.nickname ?? "Você",
          )
        ) : (
          <div className="welcome">
            <h1>Seu espaço começa aqui</h1>
            <p>Crie um servidor ou aceite um convite de amizade.</p>
            <Button onClick={() => modal.current?.showModal()}>
              Abrir comunidade
            </Button>
          </div>
        )}
      </motion.div>
    </div>
  );
}
