import { useState } from "react";
import {
  Check,
  Clock3,
  Copy,
  MessagesSquare,
  Share2,
  UserPlus,
  Users,
} from "lucide-react";
import { Button } from "../button";
import type { useCommunity } from "../useCommunity";
import type { Directory } from "../../domain/community";
import { ConfirmDialog } from "../ui";

type Contact = Directory["contacts"][number];

export function FriendsPanel({
  vm,
  user,
  nickname,
  sent,
  friends,
  copyNotice,
  setCopyNotice,
  friendId,
  setFriendId,
  closeDialog,
}: {
  vm: ReturnType<typeof useCommunity>;
  user: string;
  nickname: string;
  sent: Contact[];
  friends: Contact[];
  copyNotice: string;
  setCopyNotice: (value: string) => void;
  friendId: string;
  setFriendId: (value: string) => void;
  closeDialog: () => void;
}) {
  const [declining, setDeclining] = useState<string | null>(null);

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

  const hasConnections =
    vm.incoming.length > 0 || sent.length > 0 || friends.length > 0;

  return (
    <div className="friends-panel grid min-w-0 gap-4">
      <section className="friend-pass" aria-labelledby="friend-profile-title">
        <div className="pass-head">
          <span className="avatar" aria-hidden="true">
            {Array.from(nickname)[0]?.toUpperCase()}
          </span>
          <div className="pass-identity">
            <strong id="friend-profile-title" dir="auto">
              {nickname}
            </strong>
            <p>Compartilhe seu ID para receber pedidos de amizade.</p>
          </div>
          <div className="pass-actions">
            <Button variant="ghost" onClick={copyId}>
              {copyNotice === "ID copiado." ? (
                <Check size={16} aria-hidden="true" />
              ) : (
                <Copy size={16} aria-hidden="true" />
              )}
              {copyNotice === "ID copiado." ? "Copiado" : "Copiar ID"}
            </Button>
            {typeof navigator.share === "function" && (
              <Button variant="ghost" onClick={shareId}>
                <Share2 size={16} aria-hidden="true" />
                Compartilhar
              </Button>
            )}
          </div>
        </div>
        <div className="pass-body">
          <span className="pass-label">Seu ID de amizade</span>
          <bdi>{user}</bdi>
          <p role="status">{copyNotice}</p>
        </div>
      </section>

      <div
        className="friend-actions-grid grid min-w-0 gap-3 min-[820px]:grid-cols-2"
        role="group"
        aria-label="Adicionar amigos"
      >
        <section className="server-action min-w-0">
          <h3>
            <UserPlus className="text-[#b8beff]" size={19} aria-hidden="true" />
            Adicionar pelo ID
          </h3>
          <p className="m-0 -mt-1 mb-3 text-sm leading-5 text-muted">
            Cole o ID que a pessoa compartilhou com você. Ela poderá aceitar ou
            recusar o pedido.
          </p>
          <form
            className="community-form friend-form my-0 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 max-[640px]:grid-cols-1"
            onSubmit={(event) => {
              event.preventDefault();
              vm.requestFriend(friendId, () => setFriendId(""));
            }}
          >
            <label className="col-span-full" htmlFor="friend-id">
              ID de amizade
            </label>
            <input
              id="friend-id"
              className="max-[640px]:min-h-12 max-[640px]:text-base"
              type="text"
              value={friendId}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={36}
              placeholder="Cole o ID aqui"
              required
              onChange={(event) => {
                setFriendId(event.target.value);
                vm.clearNotice();
              }}
            />
            <Button
              disabled={vm.busy}
              className="max-[640px]:min-h-12 max-[640px]:w-full"
            >
              Enviar pedido
            </Button>
          </form>
        </section>

        <section className="server-action min-w-0">
          <h3>
            <Users className="text-[#b8beff]" size={19} aria-hidden="true" />
            Encontrar alguém
          </h3>
          <p className="m-0 -mt-1 mb-3 text-sm leading-5 text-muted">
            Procure pelo nome de usuário ou apelido para enviar um pedido.
          </p>
          <label
            className="grid gap-1 text-sm font-semibold"
            htmlFor="friend-search"
          >
            Nome de usuário ou apelido
          </label>
          <input
            id="friend-search"
            className="min-h-11 w-full min-w-0 rounded-lg border border-line bg-canvas px-3 text-ink max-[640px]:min-h-12 max-[640px]:text-base"
            type="search"
            autoComplete="off"
            value={vm.searchFriends.value}
            onChange={(event) => {
              vm.searchFriends.set(event.target.value);
              vm.clearNotice();
            }}
            placeholder="Digite pelo menos 2 caracteres"
          />
          <p
            className="mb-0 mt-2 text-sm text-muted"
            role="status"
            aria-live="polite"
          >
            {vm.searchFriends.loading
              ? "Procurando…"
              : vm.searchFriends.error
                ? "Não foi possível procurar pessoas. Verifique a conexão e tente novamente."
                : vm.searchFriends.ready && vm.searchFriends.people.length === 0
                  ? "Nenhuma pessoa encontrada."
                  : !vm.searchFriends.ready
                    ? "Digite pelo menos 2 caracteres para procurar."
                    : ""}
          </p>
          {vm.searchFriends.people.length > 0 && (
            <ul className="mt-2 grid list-none gap-2 p-0">
              {vm.searchFriends.people.map((person) => {
                const contact = vm.query.data?.contacts.find(
                  (item) =>
                    item.sender === person.user_id ||
                    item.recipient === person.user_id,
                );
                return (
                  <li
                    className="flex min-w-0 items-center gap-3 rounded-xl border border-line bg-surface p-2.5 max-[640px]:flex-wrap"
                    key={person.user_id}
                  >
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate" dir="auto">
                        {person.nickname}
                      </strong>
                      {person.username && (
                        <small className="block truncate text-muted">
                          @{person.username}
                        </small>
                      )}
                    </span>
                    <Button
                      className="max-[640px]:min-h-12 max-[640px]:flex-1"
                      disabled={vm.busy || !!contact}
                      variant={contact ? "ghost" : "default"}
                      onClick={() => vm.requestFriend(person.user_id)}
                    >
                      {contact?.room
                        ? "Já são amigos"
                        : contact
                          ? "Pedido pendente"
                          : "Adicionar"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {!hasConnections && (
        <section className="friend-empty rounded-2xl border border-dashed border-line bg-surface p-5 text-center">
          <span className="friend-empty-icon" aria-hidden="true">
            <Users size={22} />
          </span>
          <h3 className="m-0 mt-2 text-base font-semibold">
            Sua lista de amigos começa aqui
          </h3>
          <p className="m-0 mt-1 text-sm leading-5 text-muted">
            Adicione alguém pelo ID ou envie um pedido para uma pessoa do
            aura67.
          </p>
        </section>
      )}

      {vm.incoming.length > 0 && (
        <section className="friend-collection" aria-labelledby="incoming-title">
          <header className="friend-collection-heading">
            <h3 id="incoming-title">Pedidos recebidos</h3>
            <span className="member-count">{vm.incoming.length}</span>
          </header>
          <div className="friend-rows">
            {vm.incoming.map((contact) => (
              <article className="friend-row" key={contact.sender}>
                <div className="friend-row-person">
                  <strong dir="auto">{vm.name(contact.sender)}</strong>
                  <small>ID · {contact.sender.slice(0, 8)}</small>
                </div>
                <div className="friend-row-actions">
                  <Button
                    className="max-[640px]:min-h-12"
                    disabled={vm.busy}
                    onClick={() => vm.run("accept", "", contact.sender)}
                  >
                    Aceitar
                  </Button>
                  <Button
                    variant="ghost"
                    className="max-[640px]:min-h-12"
                    disabled={vm.busy}
                    onClick={() => setDeclining(contact.sender)}
                  >
                    Recusar
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {friends.length > 0 && (
        <section className="friend-collection" aria-labelledby="friends-title">
          <header className="friend-collection-heading">
            <h3 id="friends-title">Seus amigos</h3>
            <span className="member-count">{friends.length}</span>
          </header>
          <div className="friend-rows">
            {friends.map((contact) => {
              const friendId =
                contact.sender === user ? contact.recipient : contact.sender;
              const name = vm.name(friendId);
              return (
                <article className="friend-row" key={contact.room}>
                  <div className="friend-row-person">
                    <strong dir="auto">{name}</strong>
                    <small>Amigo</small>
                  </div>
                  <Button
                    variant="ghost"
                    className="max-[640px]:min-h-12"
                    aria-label={"Conversar com " + name}
                    onClick={() => {
                      vm.pick("dm");
                      vm.select(contact.room!);
                      closeDialog();
                    }}
                  >
                    <MessagesSquare size={16} aria-hidden="true" />
                    Conversar
                  </Button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {sent.length > 0 && (
        <section className="friend-collection" aria-labelledby="sent-title">
          <header className="friend-collection-heading">
            <h3 id="sent-title">Pedidos enviados</h3>
            <span className="member-count">{sent.length}</span>
          </header>
          <div className="friend-rows">
            {sent.map((contact) => (
              <article className="friend-row" key={contact.recipient}>
                <div className="friend-row-person">
                  <strong dir="auto">{vm.name(contact.recipient)}</strong>
                  <small>ID · {contact.recipient.slice(0, 8)}</small>
                </div>
                <span className="friend-pending">
                  <Clock3 size={15} aria-hidden="true" />
                  Aguardando resposta
                </span>
              </article>
            ))}
          </div>
        </section>
      )}

      <ConfirmDialog
        open={declining !== null}
        title="Recusar este pedido?"
        description={
          declining
            ? `O pedido de amizade de ${vm.name(declining)} será recusado. A pessoa poderá enviar um novo pedido depois.`
            : ""
        }
        confirmLabel="Recusar"
        busy={vm.busy}
        onClose={() => setDeclining(null)}
        onConfirm={() => {
          if (declining) vm.run("decline", "", declining);
          setDeclining(null);
        }}
      />
    </div>
  );
}
