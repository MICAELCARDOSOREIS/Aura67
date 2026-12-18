import { useEffect, useId, useRef, useState } from "react";
import { AtSign, Hash, Search, SearchX, X } from "lucide-react";
import { EmptyState, IconButton, Kbd, cx, focusRing } from "./ui";

/**
 * Paleta de busca (Ctrl/⌘ K): campo de texto + lista de botões
 * navegável por setas (destaque anunciado), Enter abre, Esc fecha
 * (nativo do dialog). Sem combobox/listbox: o campo continua textbox.
 */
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
  const [active, setActive] = useState(0);
  const listId = useId();
  const results = channels.filter((c) =>
    c.name
      .toLocaleLowerCase("pt-BR")
      .includes(term.trim().toLocaleLowerCase("pt-BR")),
  );
  const Icon = direct ? AtSign : Hash;
  function open() {
    dialog.current?.showModal();
    input.current?.focus();
    input.current?.select();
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
        type="button"
        className={cx(
          "find-channel mx-2.5 mt-3 flex min-h-11 items-center gap-2 rounded-xl border border-line bg-input px-3 text-sm text-quiet",
          "motion-safe:transition-colors hover:border-accent-soft/50 hover:text-ink max-[800px]:hidden",
          focusRing,
        )}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+k Meta+k"
        onClick={open}
      >
        <Search size={16} aria-hidden="true" className="flex-none" />
        <span className="flex-1 text-left">{label}</span>
        <Kbd>Ctrl K</Kbd>
      </button>
      <dialog
        className="finder fixed inset-x-0 top-[12dvh] mx-auto w-[min(520px,calc(100vw-24px))] overflow-hidden rounded-3xl border border-line bg-elevated p-0 text-ink shadow-[var(--shadow-modal)] backdrop:bg-black/70 backdrop:backdrop-blur-[2px]"
        ref={dialog}
        aria-label={label}
        onClose={() => {
          setTerm("");
          setActive(0);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <form
          className="flex items-center gap-2 border-b border-line bg-sidebar px-3 py-2 focus-within:shadow-[inset_0_0_0_2px_var(--color-cyan)]"
          onSubmit={(e) => {
            e.preventDefault();
            const target = results[active] ?? results[0];
            if (target) go(target.id);
          }}
        >
          <Search
            size={20}
            aria-hidden="true"
            className="flex-none text-accent-soft"
          />
          <input
            className="min-h-11 min-w-0 flex-1 bg-transparent px-1.5 text-base text-ink placeholder:text-faint focus-visible:outline-none"
            ref={input}
            aria-controls={listId}
            aria-describedby={`${listId}-hint`}
            aria-label={label}
            placeholder={label}
            value={term}
            autoComplete="off"
            onChange={(e) => {
              setTerm(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
              e.preventDefault();
              if (!results.length) return;
              setActive((current) =>
                e.key === "ArrowDown"
                  ? (current + 1) % results.length
                  : (current - 1 + results.length) % results.length,
              );
            }}
          />
          <IconButton
            label="Fechar busca"
            tooltip="Fechar busca (Esc)"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </IconButton>
        </form>
        <div className="max-h-[52dvh] overflow-y-auto overscroll-contain p-2">
          {results.length > 0 ? (
            <ul
              id={listId}
              aria-label={label}
              className="m-0 grid list-none gap-0.5 p-0"
            >
              {results.map((c, index) => (
                <li key={c.id} id={`${listId}-${c.id}`}>
                  <button
                    type="button"
                    aria-current={index === active ? "true" : undefined}
                    className={cx(
                      "flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-[15px] font-medium",
                      "motion-safe:transition-colors",
                      index === active
                        ? "bg-accent/30 text-white shadow-[inset_2px_0_0_var(--color-cyan)]"
                        : "text-muted hover:bg-hover hover:text-white",
                      focusRing,
                    )}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => go(c.id)}
                  >
                    <Icon
                      size={19}
                      aria-hidden="true"
                      className="flex-none text-quiet"
                    />
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    {index === active && (
                      <Kbd>
                        <span aria-hidden="true">↵</span>
                        <span className="sr-only">Enter para abrir</span>
                      </Kbd>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={SearchX}
              title="Nenhum resultado."
              description={
                term.trim()
                  ? `Nada encontrado para “${term.trim()}”. Confira a grafia ou tente outro termo.`
                  : "Ainda não há nada para buscar aqui."
              }
              className="border-0 bg-transparent py-6"
            />
          )}
        </div>
        <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line bg-sidebar px-4 py-2.5 text-xs text-quiet">
          <span className="inline-flex items-center gap-1.5">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> navegar
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Kbd>Enter</Kbd> abrir
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Kbd>Esc</Kbd> fechar
          </span>
          <span role="status" className="ml-auto">
            {results.length} {results.length === 1 ? "resultado" : "resultados"}
            {results[active] ? `. Selecionado: ${results[active].name}` : ""}
          </span>
          <span id={`${listId}-hint`} className="sr-only">
            Use as setas para escolher e Enter para abrir.
          </span>
        </p>
      </dialog>
    </>
  );
}
