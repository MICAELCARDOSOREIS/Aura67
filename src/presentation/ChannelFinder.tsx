import { useEffect, useRef, useState } from "react";
import { AtSign, Hash, Search, X } from "lucide-react";
import { Button } from "./button";

export function ChannelFinder({
  channels,
  direct,
  select,
}: {
  channels: { id: string; name: string }[];
  direct: boolean;
  select: (id: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [term, setTerm] = useState("");
  const results = channels.filter((c) =>
    c.name
      .toLocaleLowerCase("pt-BR")
      .includes(term.trim().toLocaleLowerCase("pt-BR")),
  );
  const Icon = direct ? AtSign : Hash;
  function open() {
    dialog.current?.showModal();
    input.current?.focus();
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        open();
      }
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  function go(id: string) {
    dialog.current?.close();
    select(id);
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLTextAreaElement>(".composer textarea")
        ?.focus(),
    );
  }
  const label = direct ? "Buscar conversa" : "Buscar canal";
  return (
    <>
      <button
        className="find-channel"
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+k Meta+k"
        onClick={open}
      >
        <Search size={16} />
        {label}
        <kbd>Ctrl K</kbd>
      </button>
      <dialog
        className="finder"
        ref={dialog}
        aria-label={label}
        onClose={() => setTerm("")}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (results[0]) go(results[0].id);
          }}
        >
          <Search size={20} />
          <input
            ref={input}
            aria-label={label}
            placeholder={label}
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
          <Button
            type="button"
            variant="ghost"
            aria-label="Fechar busca"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </Button>
        </form>
        <div>
          {results.map((c) => (
            <Button key={c.id} variant="ghost" onClick={() => go(c.id)}>
              <Icon size={19} />
              {c.name}
            </Button>
          ))}
          {!results.length && <p role="status">Nenhum resultado.</p>}
        </div>
      </dialog>
    </>
  );
}
