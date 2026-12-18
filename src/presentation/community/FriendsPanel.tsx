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
import type { Directory, Profile } from "../../domain/community";

type Contact = Directory["contacts"][number];

export function FriendsPanel({
  vm,
  user,
  nickname,
  people,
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
  people: Profile[];
  sent: Contact[];
  friends: Contact[];
  copyNotice: string;
  setCopyNotice: (value: string) => void;
  friendId: string;
  setFriendId: (value: string) => void;
  closeDialog: () => void;
}) {
  const [selectedPerson, setSelectedPerson] = useState("");
  const [peopleSearch, setPeopleSearch] = useState("");
  const visiblePeople = people.filter((person) =>
    person.nickname
      .toLocaleLowerCase("pt-BR")
      .includes(peopleSearch.trim().toLocaleLowerCase("pt-BR")),
  );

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
            <UserPlus className="text-[#b8beff]" size={19} />
            Adicionar pelo ID
          </h3>
          <p className="m-0 -mt-1 mb-3 text-sm leading-5 text-muted">
            Cole o ID que a pessoa compartilhou com você. Ela poderá aceitar ou
            recusar o pedido.
          </p>
          <form
            className="community-form friend-form my-0 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 max-[520px]:grid-cols-1"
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
            <Button disabled={vm.busy}>Enviar pedido</Button>
          </form>
        </section>

        {people.length > 0 && (
          <section className="server-action min-w-0">
            <h3>
              <Users className="text-[#b8beff]" size={19} />
              Encontrar alguém
            </h3>
            <p className="m-0 -mt-1 mb-3 text-sm leading-5 text-muted">
              Escolha uma pessoa que já usa o aura67 para enviar um pedido.
            </p>
            <form
              className="community-form friend-form my-0 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 max-[520px]:grid-cols-1"
              onSubmit={(event) => {
                event.preventDefault();
                vm.requestFriend(selectedPerson, () => setSelectedPerson(""));
              }}
            >
              <label className="col-span-full" htmlFor="friend-search">
                Buscar por nome
              </label>
              <input
                id="friend-search"
                type="search"
                value={peopleSearch}
                placeholder="Digite o nome da pessoa"
                autoComplete="off"
                onChange={(event) => setPeopleSearch(event.target.value)}
              />
              <label className="col-span-full" htmlFor="friend-name">
                Pessoa{peopleSearch ? ` (${visiblePeople.length} encontrada${visiblePeople.length === 1 ? "" : "s"})` : ""}
              </label>
              <select
                id="friend-name"
                name="person"
                value={selectedPerson}
                required
                onChange={(event) => {
                  setSelectedPerson(event.target.value);
                  vm.clearNotice();
                }}
              >
                <option value="">Escolha uma pessoa</option>
                {visiblePeople.map((person) => (
                  <option value={person.user_id} key={person.user_id}>
                    {person.nickname} · {person.user_id.slice(0, 8)}
                  </option>
                ))}
              </select>
              <Button disabled={vm.busy}>Enviar pedido</Button>
            </form>
          </section>
        )}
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
                  <strong>{vm.name(contact.sender)}</strong>
                  <small>ID · {contact.sender.slice(0, 8)}</small>
                </div>
                <div className="friend-row-actions">
                  <Button
                    disabled={vm.busy}
                    onClick={() => vm.run("accept", "", contact.sender)}
                  >
                    Aceitar
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={vm.busy}
                    onClick={() => vm.run("decline", "", contact.sender)}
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
                    <strong>{name}</strong>
                    <small>Amigo</small>
                  </div>
                  <Button
                    variant="ghost"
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
                  <strong>{vm.name(contact.recipient)}</strong>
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
    </div>
  );
}
