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
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          vm.run(
            op,
            String(new FormData(e.currentTarget).get("value")),
            target,
          );
        }}
      >
        <input
          name="value"
          required
          aria-label={label}
          placeholder={label}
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
        <div className="community-heading"><span>ESPAÇOS E CANAIS</span></div>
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
        <nav aria-label="Canais">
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
          {vm.incoming.length || null}
        </Button>
      </aside>
      <dialog ref={modal} aria-label="Gerenciar comunidade">
        <div className="flex justify-between items-center">
          <b>Comunidade</b>
          <Button variant="ghost" onClick={() => modal.current?.close()}>
            Fechar
          </Button>
        </div>
        <p role="status">{vm.notice}</p>
        <h2>Perfil · {vm.name(user)}</h2>
        {field("profile", "Seu apelido")}
        <h2>Servidores</h2>
        {field("create", "Nome do servidor")}
        {vm.space?.owner_id === user && (
          <>
            <h2>{vm.space.name} · Proprietário</h2>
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
            <h2>Amigos</h2>
            <p>Seu ID · {user}</p>
            {field("request", "ID de um amigo")}
            {vm.incoming.map((c) => (
              <div key={c.sender}>
                {vm.name(c.sender)} · {c.sender}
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
      <motion.div className="community-content" key={vm.active?.id ?? "empty"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16 }}>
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
