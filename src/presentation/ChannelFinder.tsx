import { useEffect, useId, useRef, useState } from "react";
import { AtSign, Hash, Search, SearchX, X } from "lucide-react";
import { SheetHandle, sheetClass, useSheetDrag } from "./community/sheet";
import { EmptyState, IconButton, Kbd, cx, focusRing } from "./ui";

/**
 * Paleta de busca (Ctrl/⌘ K ou toque no botão "Buscar canal"): campo de
 * texto + lista de botões navegável por setas (destaque anunciado),
 * Enter abre, Esc fecha (nativo do dialog). Sem combobox/listbox: o
 * campo continua textbox. No celular o botão fica visível (sem a dica
 * de teclado) e a paleta vira folha inferior de largura total, com
 * alvos de 48px e a lista rolando por dentro.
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
  const drag = useSheetDrag(() => dialog.current?.close());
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
  // Mantém o item destacado visível ao navegar com as setas.
  useEffect(() => {
    const target = results[active];
    if (target && dialog.current?.open) {
      document
        .getElementById(`${listId}-${target.id}`)
        ?.scrollIntoView({ block: "nearest" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  function go(id: string) {
    dialog.current?.close();
    select(id);
    // Só devolve o foco ao campo de mensagem com teclado físico; no
    // toque isso abriria o teclado virtual sem a pessoa pedir.
    if (window.matchMedia("(pointer: fine)").matches) {
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLTextAreaElement>(".composer textarea")
          ?.focus(),
      );
    }
  }
  const label = direct ? "Buscar conversa" : "Buscar canal";
  return (
    <>
      <button
        type="button"
        className={cx(
          "find-channel mx-2.5 mt-3 flex min-h-11 items-center gap-2 rounded-xl border border-line bg-input px-3 text-sm text-quiet",
          "motion-safe:transition-colors hover:border-accent-soft/50 hover:text-ink",
          "max-[800px]:mx-2 max-[800px]:mb-2 max-[800px]:mt-2 max-[800px]:min-h-12 max-[800px]:text-[15px]",
          focusRing,
        )}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+k Meta+k"
        onClick={open}
      >
        <Search size={16} aria-hidden="true" className="flex-none" />
        <span className="flex-1 text-left">{label}</span>
        <span className="max-[800px]:hidden">
          <Kbd>Ctrl K</Kbd>
        </span>
      </button>
      <dialog
        data-sheet
        className={cx(
          "finder fixed inset-x-0 top-[12dvh] mx-auto flex-col overflow-hidden rounded-3xl border border-line bg-elevated p-0 text-ink shadow-[var(--shadow-modal)] backdrop:bg-black/70 backdrop:backdrop-blur-[2px] open:flex",
          "w-[min(520px,calc(100vw-24px))]",
          sheetClass,
        )}
        ref={dialog}
        aria-label={label}
        onClose={() => {
          if (dialog.current) dialog.current.style.transform = "";
          setTerm("");
          setActive(0);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <SheetHandle drag={drag} />
        <form
          className="flex flex-none items-center gap-1.5 border-b border-line bg-sidebar px-3 py-2 focus-within:shadow-[inset_0_0_0_2px_var(--color-cyan)] max-[640px]:px-2 max-[640px]:pt-1"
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
            className="min-h-11 min-w-0 flex-1 bg-transparent px-1.5 text-base text-ink placeholder:text-faint focus-visible:outline-none max-[640px]:min-h-12"
            ref={input}
            type="search"
            enterKeyHint="search"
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
          {term && (
            <IconButton
              label="Limpar busca"
              className="max-[640px]:size-12"
              onClick={() => {
                setTerm("");
                setActive(0);
                input.current?.focus();
              }}
            >
              <X size={20} aria-hidden="true" />
            </IconButton>
          )}
          <IconButton
            label="Fechar busca"
            tooltip="Fechar busca (Esc)"
            className="max-[640px]:size-12"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </IconButton>
        </form>
        <div className="max-h-[52dvh] min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 max-[640px]:max-h-none">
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
                      "motion-safe:transition-colors max-[640px]:min-h-12",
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
                      <span className="max-[640px]:hidden">
                        <Kbd>
                          <span aria-hidden="true">↵</span>
                          <span className="sr-only">Enter para abrir</span>
                        </Kbd>
                      </span>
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
        <p className="m-0 flex flex-none flex-wrap items-center gap-x-3 gap-y-1 border-t border-line bg-sidebar px-4 py-2.5 text-xs text-quiet max-[640px]:pb-[max(10px,env(safe-area-inset-bottom))]">
          <span className="inline-flex items-center gap-1.5 max-[640px]:hidden">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> navegar
          </span>
          <span className="inline-flex items-center gap-1.5 max-[640px]:hidden">
            <Kbd>Enter</Kbd> abrir
          </span>
          <span className="inline-flex items-center gap-1.5 max-[640px]:hidden">
            <Kbd>Esc</Kbd> fechar
          </span>
          <span role="status" className="ml-auto max-[640px]:ml-0">
            {results.length} {results.length === 1 ? "resultado" : "resultados"}
            {results[active] ? `. Selecionado: ${results[active].name}` : ""}
          </span>
          <span id={`${listId}-hint`} className="sr-only">
            Use as setas para escolher e Enter para abrir. No celular, toque em
            um resultado para abrir.
          </span>
        </p>
      </dialog>
    </>
  );
}
