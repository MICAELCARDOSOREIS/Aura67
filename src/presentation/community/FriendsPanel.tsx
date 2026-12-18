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
import {
  Avatar,
  Badge,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Notice,
  SectionHeader,
  Select,
} from "../ui";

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
  const [declining, setDeclining] = useState<string | null>(null);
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
      <section
        className="friend-pass overflow-hidden rounded-3xl border border-line bg-[linear-gradient(130deg,rgb(80_91_213/30%),rgb(87_200_232/12%)_60%,transparent)] shadow-[var(--shadow-pop)]"
        aria-labelledby="friend-profile-title"
      >
        <div className="pass-head flex flex-wrap items-center gap-3 p-4 pb-3">
          <Avatar name={nickname} size="lg" status="Online" decorative />
          <div className="pass-identity min-w-0 flex-1">
            <strong
              id="friend-profile-title"
              dir="auto"
              className="block truncate text-lg leading-6"
            >
              {nickname}
            </strong>
            <p className="m-0 text-sm leading-5 text-muted">
              Compartilhe seu ID para receber pedidos de amizade.
            </p>
          </div>
          <div className="pass-actions flex flex-wrap gap-2">
            <Button variant="subtle" onClick={copyId}>
              {copyNotice === "ID copiado." ? (
                <Check size={16} aria-hidden="true" />
              ) : (
                <Copy size={16} aria-hidden="true" />
              )}
              {copyNotice === "ID copiado." ? "Copiado" : "Copiar ID"}
            </Button>
            {typeof navigator.share === "function" && (
              <Button variant="outline" onClick={shareId}>
                <Share2 size={16} aria-hidden="true" />
                Compartilhar
              </Button>
            )}
          </div>
        </div>
        <div className="pass-body grid gap-1.5 border-t border-line/70 bg-rail/50 px-4 py-3">
          <span className="pass-label text-[11px] font-bold uppercase tracking-[0.08em] text-accent-soft">
            Seu ID de amizade
          </span>
          <bdi className="break-all font-mono text-sm text-ink">{user}</bdi>
          {copyNotice && (
            <Notice tone={copyNotice === "ID copiado." ? "success" : "warning"}>
              {copyNotice}
            </Notice>
          )}
        </div>
      </section>

      <div
        className="friend-actions-grid grid min-w-0 gap-3 min-[820px]:grid-cols-2"
        role="group"
        aria-label="Adicionar amigos"
      >
        <Card className="server-action grid content-start gap-3">
          <SectionHeader
            icon={UserPlus}
            title="Adicionar pelo ID"
            description="Cole o ID que a pessoa compartilhou com você. Ela poderá aceitar ou recusar o pedido."
          />
          <form
            className="community-form friend-form grid gap-2.5"
            onSubmit={(event) => {
              event.preventDefault();
              vm.requestFriend(friendId, () => setFriendId(""));
            }}
          >
            <Field label="ID de amizade">
              <Input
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
            </Field>
            <Button
              disabled={vm.busy}
              className="w-full sm:w-auto sm:justify-self-start"
            >
              Enviar pedido
            </Button>
          </form>
        </Card>

        {people.length > 0 && (
          <Card className="server-action grid content-start gap-3">
            <SectionHeader
              icon={Users}
              title="Encontrar alguém"
              description="Escolha uma pessoa que já usa o aura67 para enviar um pedido."
            />
            <form
              className="community-form friend-form grid gap-2.5"
              onSubmit={(event) => {
                event.preventDefault();
                vm.requestFriend(selectedPerson, () => setSelectedPerson(""));
              }}
            >
              <Field label="Buscar por nome">
                <Input
                  id="friend-search"
                  type="search"
                  value={peopleSearch}
                  placeholder="Digite o nome da pessoa"
                  autoComplete="off"
                  onChange={(event) => setPeopleSearch(event.target.value)}
                />
              </Field>
              <Field
                label={`Pessoa${peopleSearch ? ` (${visiblePeople.length} encontrada${visiblePeople.length === 1 ? "" : "s"})` : ""}`}
                hint={
                  peopleSearch && visiblePeople.length === 0
                    ? "Ninguém encontrado com esse nome. Tente outro termo."
                    : undefined
                }
              >
                <Select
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
                </Select>
              </Field>
              <Button
                disabled={vm.busy}
                className="w-full sm:w-auto sm:justify-self-start"
              >
                Enviar pedido
              </Button>
            </form>
          </Card>
        )}
      </div>

      {!hasConnections && (
        <EmptyState
          icon={Users}
          title="Sua lista de amigos começa aqui"
          description="Adicione alguém pelo ID ou envie um pedido para uma pessoa do aura67."
          className="friend-empty"
        />
      )}

      {vm.incoming.length > 0 && (
        <section
          className="friend-collection grid gap-2"
          aria-labelledby="incoming-title"
        >
          <SectionHeader
            as="h3"
            id="incoming-title"
            title="Pedidos recebidos"
            count={vm.incoming.length}
          />
          <div className="friend-rows grid gap-1.5">
            {vm.incoming.map((contact) => {
              const name = vm.name(contact.sender);
              return (
                <article
                  className="friend-row flex min-h-11 flex-wrap items-center gap-3 rounded-2xl border border-line bg-sidebar p-2.5 motion-safe:transition-colors hover:bg-hover"
                  key={contact.sender}
                >
                  <Avatar name={name} size="md" decorative />
                  <div className="friend-row-person min-w-0 flex-1">
                    <strong className="block truncate" dir="auto">
                      {name}
                    </strong>
                    <small className="text-quiet">
                      ID · {contact.sender.slice(0, 8)}
                    </small>
                  </div>
                  <div className="friend-row-actions flex flex-wrap gap-2">
                    <Button
                      disabled={vm.busy}
                      aria-label={"Aceitar pedido de " + name}
                      onClick={() => vm.run("accept", "", contact.sender)}
                    >
                      Aceitar
                    </Button>
                    <Button
                      variant="ghost"
                      className="border border-line text-[#ffc2b8] hover:bg-[#3c2328]"
                      aria-label={"Recusar pedido de " + name}
                      disabled={vm.busy}
                      onClick={() => setDeclining(contact.sender)}
                    >
                      Recusar
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {friends.length > 0 && (
        <section
          className="friend-collection grid gap-2"
          aria-labelledby="friends-title"
        >
          <SectionHeader
            as="h3"
            id="friends-title"
            title="Seus amigos"
            count={friends.length}
          />
          <div className="friend-rows grid gap-1.5">
            {friends.map((contact) => {
              const friendId =
                contact.sender === user ? contact.recipient : contact.sender;
              const name = vm.name(friendId);
              return (
                <article
                  className="friend-row flex min-h-11 flex-wrap items-center gap-3 rounded-2xl border border-line bg-sidebar p-2.5 motion-safe:transition-colors hover:bg-hover"
                  key={contact.room}
                >
                  <Avatar name={name} size="md" decorative />
                  <div className="friend-row-person min-w-0 flex-1">
                    <strong className="block truncate" dir="auto">
                      {name}
                    </strong>
                    <small className="text-quiet">Amigo</small>
                  </div>
                  <Button
                    variant="subtle"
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
        <section
          className="friend-collection grid gap-2"
          aria-labelledby="sent-title"
        >
          <SectionHeader
            as="h3"
            id="sent-title"
            title="Pedidos enviados"
            count={sent.length}
          />
          <div className="friend-rows grid gap-1.5">
            {sent.map((contact) => {
              const name = vm.name(contact.recipient);
              return (
                <article
                  className="friend-row flex min-h-11 flex-wrap items-center gap-3 rounded-2xl border border-line bg-sidebar p-2.5"
                  key={contact.recipient}
                >
                  <Avatar name={name} size="md" decorative />
                  <div className="friend-row-person min-w-0 flex-1">
                    <strong className="block truncate" dir="auto">
                      {name}
                    </strong>
                    <small className="text-quiet">
                      ID · {contact.recipient.slice(0, 8)}
                    </small>
                  </div>
                  <Badge tone="warning" className="normal-case tracking-normal">
                    <Clock3 size={14} aria-hidden="true" />
                    Aguardando resposta
                  </Badge>
                </article>
              );
            })}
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
