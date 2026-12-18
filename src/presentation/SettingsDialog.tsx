import { useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { X, type LucideIcon } from "lucide-react";
import { Button } from "./button";

type Section = { label: string; icon: LucideIcon; content: ReactNode };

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
      className={`community-dialog fixed inset-0 m-auto flex-col overflow-hidden rounded-[20px] border border-line bg-surface-raised p-0 text-ink shadow-[var(--shadow-modal)] open:flex ${layout === "wide" ? "community-dialog--wide max-h-[min(92dvh,900px)] w-[min(960px,calc(100vw-32px))]" : "max-h-[calc(100dvh-32px)] w-[min(560px,calc(100vw-32px))]"}`}
      aria-labelledby={id}
      onClose={() => {
        setActive(0);
        if (scroll.current) scroll.current.scrollTop = 0;
        onReset();
        onDismiss?.();
      }}
    >
      <header className="dialog-heading flex flex-none items-center justify-between gap-4 border-0 px-5 pb-2 pt-3">
        <div className="min-w-0">
          <h2 id={id}>{title}</h2>
          {description && (
            <p className="m-0 mt-1 text-sm font-normal leading-5 text-muted">
              {description}
            </p>
          )}
        </div>
        <Button
          variant="ghost"
          aria-label="Fechar"
          title="Fechar (Esc)"
          onClick={() => dialog.current?.close()}
        >
          <X size={21} />
        </Button>
      </header>
      <div className="settings-nav flex-none">
        <div
          className="flex gap-1.5 overflow-x-auto border-b border-line px-4 pb-3 pt-1"
          role="tablist"
          aria-label={title}
        >
          {sections.map(({ label, icon: Icon }, index) => (
            <button
              type="button"
              key={label}
              id={id + "-tab-" + index}
              role="tab"
              className="flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-semibold text-muted aria-selected:bg-[#363955] aria-selected:text-white max-[480px]:gap-1.5 max-[480px]:px-2 max-[480px]:text-[13px]"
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
              <Icon size={19} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>
      <div
        className="community-sections min-h-0 flex-1 overflow-y-auto overscroll-contain bg-surface-raised p-4 [scrollbar-gutter:stable] max-[480px]:p-2.5"
        ref={scroll}
      >
        {sections.map(({ label, content }, index) => (
          <div
            key={label}
            id={id + "-page-" + index}
            role="tabpanel"
            aria-labelledby={id + "-tab-" + index}
            hidden={active !== index}
          >
            {content}
          </div>
        ))}
      </div>
      <p
        className="community-notice flex-none text-sm text-muted"
        role="status"
      >
        {notice}
      </p>
      {footer && (
        <div className="settings-footer flex-none border-t border-line bg-sidebar p-3">
          {footer}
        </div>
      )}
    </dialog>
  );
}
