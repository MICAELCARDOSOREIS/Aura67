import { useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { X, type LucideIcon } from "lucide-react";
import { IconButton, Notice, cx, focusRing } from "./ui";

type Section = { label: string; icon: LucideIcon; content: ReactNode };

/**
 * Diálogo de configurações estilo app de comunidade: navegação lateral no
 * desktop/tablet largo, abas roláveis no mobile. Teclado completo nas abas
 * (setas/Home/End), foco inicial no Fechar e retorno ao gatilho é nativo
 * do <dialog>. O aviso usa a apresentação única de Notice.
 */
export function SettingsDialog({
  dialog,
  title,
  description,
  layout = "default",
  sections,
  notice,
  onReset,
  onDismiss,
  footer,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  title: string;
  description?: string;
  layout?: "default" | "wide";
  sections: Section[];
  notice: string;
  onReset: () => void;
  onDismiss?: () => void;
  footer?: ReactNode;
}) {
  const id = useId();
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const scroll = useRef<HTMLDivElement>(null);
  function select(index: number) {
    if (index !== active) onReset();
    setActive(index);
    if (scroll.current) scroll.current.scrollTop = 0;
  }
  return (
    <dialog
      ref={dialog}
      className={cx(
        "community-dialog fixed inset-0 m-auto flex-col overflow-hidden rounded-3xl border border-line",
        "bg-chat p-0 text-ink shadow-[var(--shadow-modal)] open:flex",
        "backdrop:bg-black/70 backdrop:backdrop-blur-[2px]",
        layout === "wide"
          ? "community-dialog--wide max-h-[min(92dvh,900px)] w-[min(960px,calc(100vw-24px))] sm:w-[min(960px,calc(100vw-32px))]"
          : "max-h-[calc(100dvh-24px)] w-[min(560px,calc(100vw-24px))] sm:max-h-[calc(100dvh-32px)] sm:w-[min(560px,calc(100vw-32px))]",
      )}
      aria-labelledby={id}
      onClick={(event) => {
        if (event.target === event.currentTarget)
          dialog.current?.close();
      }}
      onClose={() => {
        setActive(0);
        if (scroll.current) scroll.current.scrollTop = 0;
        onReset();
        onDismiss?.();
      }}
    >
      <header className="dialog-heading flex flex-none items-start justify-between gap-4 border-b border-line bg-sidebar px-5 py-4 max-[480px]:px-4">
        <div className="min-w-0">
          <h2
            id={id}
            className="m-0 text-xl font-extrabold leading-7 tracking-tight"
          >
            {title}
          </h2>
          {description && (
            <p className="m-0 mt-0.5 text-sm leading-5 text-quiet">
              {description}
            </p>
          )}
        </div>
        <IconButton
          label="Fechar"
          tooltip="Fechar (Esc)"
          onClick={() => dialog.current?.close()}
        >
          <X size={21} aria-hidden="true" />
        </IconButton>
      </header>
      <div className="flex min-h-0 flex-1 max-[719px]:flex-col">
        <div className="settings-nav flex-none bg-sidebar max-[719px]:border-b max-[719px]:border-line min-[720px]:w-52 min-[720px]:border-r min-[720px]:border-line">
          <div
            className="flex gap-1 overflow-x-auto px-3 py-2.5 [scrollbar-width:none] min-[720px]:flex-col min-[720px]:overflow-visible min-[720px]:px-2.5 min-[720px]:py-3"
            role="tablist"
            aria-label={title}
          >
            {sections.map(({ label, icon: Icon }, index) => (
              <button
                type="button"
                key={label}
                id={id + "-tab-" + index}
                role="tab"
                className={cx(
                  "flex min-h-11 flex-none items-center gap-2.5 whitespace-nowrap rounded-xl px-3 text-sm font-semibold text-quiet",
                  "motion-safe:transition-colors hover:bg-hover hover:text-white",
                  "aria-selected:bg-accent/30 aria-selected:text-white aria-selected:shadow-[inset_2px_0_0_var(--color-cyan)]",
                  "min-[720px]:w-full min-[720px]:justify-start",
                  focusRing,
                )}
                aria-controls={id + "-page-" + index}
                aria-selected={active === index}
                ref={(node) => {
                  tabs.current[index] = node;
                }}
                tabIndex={active === index ? 0 : -1}
                onClick={() => select(index)}
                onKeyDown={(event) => {
                  const n = sections.length;
                  const next: Record<string, number> = {
                    ArrowDown: (active + 1) % n,
                    ArrowRight: (active + 1) % n,
                    ArrowUp: (active + n - 1) % n,
                    ArrowLeft: (active + n - 1) % n,
                    Home: 0,
                    End: n - 1,
                  };
                  if (!(event.key in next)) return;
                  event.preventDefault();
                  select(next[event.key]);
                  tabs.current[next[event.key]]?.focus();
                }}
              >
                <Icon size={19} aria-hidden="true" className="flex-none" />
                {label}
              </button>
            ))}
          </div>
        </div>
        <div
          className="community-sections min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain bg-chat p-4 [scrollbar-gutter:stable] max-[480px]:p-3 sm:p-5"
          ref={scroll}
        >
          {sections.map(({ label, content }, index) => (
            <div
              key={label}
              id={id + "-page-" + index}
              role="tabpanel"
              aria-labelledby={id + "-tab-" + index}
              hidden={active !== index}
              className="min-w-0"
            >
              {content}
            </div>
          ))}
        </div>
      </div>
      <div
        className="community-notice flex-none border-t border-line bg-sidebar px-4 py-2.5 empty:hidden"
        hidden={!notice}
      >
        {notice && <Notice>{notice}</Notice>}
      </div>
      {footer && (
        <div className="settings-footer flex-none border-t border-line bg-sidebar p-3">
          {footer}
        </div>
      )}
    </dialog>
  );
}
