import { useEffect, useId, useRef } from "react";
import { Keyboard, X } from "lucide-react";
import { SheetHandle, sheetClass, useSheetDrag } from "./community/sheet";
import { cx } from "./ui";

/**
 * Atalhos reais da interface. Cada linha daqui tem um tratador
 * correspondente: ChannelFinder (Ctrl+K), Composer (Enter,
 * Shift+Enter, Ctrl+Shift+A, Ctrl+Shift+E), Conversation
 * (Ctrl+Shift+F, Ctrl+Shift+M, Esc) e este diálogo (Ctrl+/).
 */
const SHORTCUT_GROUPS: {
  title: string;
  items: { keys: string[]; label: string }[];
}[] = [
  {
    title: "Navegação",
    items: [
      { keys: ["Ctrl", "K"], label: "Buscar canal ou conversa" },
      {
        keys: ["Ctrl", "Shift", "F"],
        label: "Buscar nas mensagens desta conversa",
      },
      { keys: ["Ctrl", "Shift", "M"], label: "Mostrar ou ocultar membros" },
    ],
  },
  {
    title: "Mensagens",
    items: [
      { keys: ["Enter"], label: "Enviar mensagem" },
      { keys: ["Shift", "Enter"], label: "Nova linha na mensagem" },
      { keys: ["Ctrl", "Shift", "A"], label: "Anexar arquivo" },
      { keys: ["Ctrl", "Shift", "E"], label: "Abrir seletor de emoji" },
    ],
  },
  {
    title: "Janelas",
    items: [
      { keys: ["Ctrl", "/"], label: "Abrir esta lista de atalhos" },
      { keys: ["Esc"], label: "Fechar diálogo, painel ou busca" },
    ],
  },
];

function KeyCap({ children }: { children: string }) {
  return (
    <kbd className="inline-flex min-h-7 min-w-7 items-center justify-center rounded-md border border-line border-b-2 bg-input px-1.5 font-sans text-xs font-semibold text-ink">
      {children}
    </kbd>
  );
}

/**
 * Botão discreto + diálogo nativo (`<dialog>` + `showModal`, mesmo
 * padrão de ChannelFinder/SettingsDialog) com os atalhos de teclado.
 * Abre com Ctrl+/ (ou Cmd+/ no macOS), fecha com Esc (nativo) e
 * devolve o foco a quem o abriu. No celular vira folha inferior
 * (arrastar a alça, tocar fora ou Esc fecha), embora o acionador
 * continue só no computador, onde há teclado físico.
 */
export function ShortcutsDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const drag = useSheetDrag(() => dialog.current?.close());

  function open() {
    const element = dialog.current;
    if (!element || element.open) return;
    element.showModal();
    // Foco inicial dentro do diálogo, no botão de fechar.
    closeButton.current?.focus();
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key === "/" &&
        !document.querySelector("dialog[open]")
      ) {
        event.preventDefault();
        open();
      }
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="grid min-h-11 min-w-11 place-items-center rounded-xl text-muted motion-safe:transition-colors hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan max-[800px]:hidden"
        title="Atalhos de teclado (Ctrl+/)"
        aria-label="Atalhos de teclado"
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+/ Meta+/"
        onClick={open}
      >
        <Keyboard size={20} aria-hidden="true" />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        data-sheet
        className={cx(
          "shortcuts-dialog fixed inset-0 m-auto max-h-[calc(100dvh-32px)] w-[min(480px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-line bg-surface-raised p-0 text-ink shadow-[0_20px_70px_#000000b3] backdrop:bg-black/60 open:flex",
          sheetClass,
        )}
        onClose={() => {
          if (dialog.current) dialog.current.style.transform = "";
          // Esc e o botão de fechar devolvem o foco ao acionador,
          // se o foco tiver ficado órfão no corpo da página.
          if (document.activeElement === document.body) {
            trigger.current?.focus();
          }
        }}
        onClick={(event) => {
          // Clique no fundo (fora do conteúdo) fecha, como nos
          // demais diálogos modais da interface.
          if (event.target === dialog.current) dialog.current?.close();
        }}
      >
        <SheetHandle drag={drag} />
        <header className="flex flex-none items-center justify-between gap-3 border-b border-line bg-surface-raised px-5 py-3 max-[640px]:px-4 max-[640px]:pt-1">
          <h2 id={titleId} className="text-base font-bold">
            Atalhos de teclado
          </h2>
          <button
            ref={closeButton}
            type="button"
            className="grid min-h-11 min-w-11 flex-none place-items-center rounded-xl text-muted motion-safe:transition-colors hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan max-[640px]:min-h-12 max-[640px]:min-w-12"
            aria-label="Fechar atalhos"
            title="Fechar (Esc)"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 max-[640px]:px-4 max-[640px]:pb-[max(16px,env(safe-area-inset-bottom))]">
          {SHORTCUT_GROUPS.map((group) => (
            <section
              key={group.title}
              aria-label={group.title}
              className="mb-5 last:mb-1"
            >
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-quiet">
                {group.title}
              </h3>
              <ul className="divide-y divide-line/60">
                {group.items.map((item) => (
                  <li
                    key={item.label}
                    className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1.5 max-[640px]:min-h-12"
                  >
                    <span className="min-w-0 flex-1 text-sm text-muted">
                      {item.label}
                    </span>
                    <span
                      className="flex flex-none items-center gap-1"
                      aria-hidden="true"
                    >
                      {item.keys.map((key, index) => (
                        <span key={key} className="flex items-center gap-1">
                          {index > 0 && (
                            <span className="text-xs text-faint">+</span>
                          )}
                          <KeyCap>{key}</KeyCap>
                        </span>
                      ))}
                    </span>
                    <span className="sr-only">{item.keys.join(" mais ")}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="mt-4 text-[13px] leading-5 text-quiet">
            No macOS, use Cmd no lugar de Ctrl. Pressione Esc para fechar este
            diálogo e voltar à conversa.
          </p>
        </div>
      </dialog>
    </>
  );
}
