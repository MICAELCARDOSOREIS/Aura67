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
        className="find-channel mx-2.5 mt-3 flex min-h-9 items-center gap-2 rounded-lg border border-white/10 bg-canvas px-2.5 text-sm text-muted max-[800px]:hidden"
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+k Meta+k"
        onClick={open}
      >
        <Search size={16} />
        {label}
        <kbd>Ctrl K</kbd>
      </button>
      <dialog
        className="finder fixed inset-0 m-auto w-[min(460px,94vw)] rounded-[15px] border border-line bg-surface-raised text-ink shadow-[0_20px_70px_#000000b3]"
        ref={dialog}
        aria-label={label}
        onClose={() => setTerm("")}
      >
        <form
          className="flex items-center gap-2 border-b border-line px-3.5 py-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (results[0]) go(results[0].id);
          }}
        >
          <Search size={20} />
          <input
            className="min-w-0 flex-1 bg-transparent px-1.5 py-1.5 text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-[#77caff]"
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
        <div className="max-h-[50dvh] overflow-auto overscroll-contain p-2.5">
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
