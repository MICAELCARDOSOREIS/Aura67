import { Check, Copy, MessagesSquare, Share2, UserPlus } from "lucide-react";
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
  return (
    <>
      <section className="friend-pass" aria-label="Seu perfil">
        <div className="pass-head">
          <span className="avatar" aria-hidden="true">
            {Array.from(nickname)[0]?.toUpperCase()}
          </span>
          <div>
            <strong dir="auto">{nickname}</strong>
            <p>Seu ID de amizade</p>
          </div>
        </div>
        <div className="pass-body">
          <bdi>{user}</bdi>
          <div className="pass-actions">
            <Button variant="ghost" onClick={copyId}>
              {copyNotice === "ID copiado." ? (
                <Check size={16} />
              ) : (
                <Copy size={16} />
              )}
              Copiar ID
            </Button>
            {typeof navigator.share === "function" && (
              <Button variant="ghost" onClick={shareId}>
                <Share2 size={16} />
                Compartilhar
              </Button>
            )}
          </div>
          <p role="status">{copyNotice}</p>
        </div>
      </section>
      {vm.incoming.length > 0 && (
        <h3>Pedidos recebidos ({vm.incoming.length})</h3>
      )}
      {vm.incoming.map((c) => (
        <div className="friend-request" key={c.sender}>
          <span>
            <strong>{vm.name(c.sender)}</strong> · {c.sender.slice(0, 8)}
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
      <h3 className="friends-title">
        <UserPlus size={19} />
        Adicionar amigos
      </h3>
      <form
        className="community-form"
        onSubmit={(event) => {
          event.preventDefault();
          vm.requestFriend(friendId, () => setFriendId(""));
        }}
      >
        <label htmlFor="friend-id">ID de um amigo</label>
        <input
          id="friend-id"
          value={friendId}
          autoComplete="off"
          spellCheck={false}
          placeholder="Cole o ID recebido"
          required
          onChange={(event) => {
            setFriendId(event.target.value);
            vm.clearNotice();
          }}
        />
        <Button disabled={vm.busy || !friendId.trim()}>Enviar pedido</Button>
      </form>
      {people.length > 0 && (
        <form
          className="community-form"
          onSubmit={(e) => {
            e.preventDefault();
            vm.requestFriend(
              String(new FormData(e.currentTarget).get("person")),
            );
          }}
        >
          <label htmlFor="friend-name">Convidar por apelido</label>
          <select id="friend-name" name="person" required defaultValue="">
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
      {sent.map((c) => (
        <div key={c.recipient} className="friend-line">
          <span>{vm.name(c.recipient)}</span>
          <small>Aguardando resposta</small>
        </div>
      ))}
      {friends.length > 0 && <h3>Seus amigos ({friends.length})</h3>}
      {friends.map((c) => {
        const name = vm.name(c.sender === user ? c.recipient : c.sender);
        return (
          <div key={c.room} className="friend-line">
            <span>{name}</span>
            <Button
              variant="ghost"
              aria-label={"Conversar com " + name}
              onClick={() => {
                vm.pick("dm");
                vm.select(c.room!);
                closeDialog();
              }}
            >
              <MessagesSquare size={16} />
              Conversar
            </Button>
          </div>
        );
      })}
    </>
  );
}
