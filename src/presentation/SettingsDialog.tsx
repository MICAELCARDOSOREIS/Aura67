import { useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { X, type LucideIcon } from "lucide-react";
import { Button } from "./button";

type Section = { label: string; icon: LucideIcon; content: ReactNode };

export function SettingsDialog({
  dialog,
  title,
  sections,
  notice,
  onReset,
  onDismiss,
  footer,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  title: string;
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
      className="community-dialog"
      aria-labelledby={id}
      onClose={() => {
        setActive(0);
        if (scroll.current) scroll.current.scrollTop = 0;
        onReset();
        onDismiss?.();
      }}
    >
      <header className="dialog-heading">
        <h2 id={id}>{title}</h2>
        <Button
          variant="ghost"
          aria-label="Fechar"
          title="Fechar (Esc)"
          onClick={() => dialog.current?.close()}
        >
          <X size={21} />
        </Button>
      </header>
      <div className="settings-nav">
        <div role="tablist" aria-label={title}>
          {sections.map(({ label, icon: Icon }, index) => (
            <button
              type="button"
              key={label}
              id={id + "-tab-" + index}
              role="tab"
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
      <div className="community-sections" ref={scroll}>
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
      <p className="community-notice" role="status">
        {notice}
      </p>
      {footer && <div className="settings-footer">{footer}</div>}
    </dialog>
  );
}
