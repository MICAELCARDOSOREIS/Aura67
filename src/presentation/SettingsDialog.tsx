import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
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
  initialIndex = 0,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  title: string;
  description?: string;
  layout?: "default" | "wide" | "sidebar";
  sections: Section[];
  notice: string;
  onReset: () => void;
  onDismiss?: () => void;
  footer?: ReactNode;
  initialIndex?: number;
}) {
  const id = useId();
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const scroll = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActive(Math.max(0, Math.min(initialIndex, sections.length - 1)));
    if (scroll.current) scroll.current.scrollTop = 0;
  }, [initialIndex, sections.length]);

  function select(index: number) {
    if (index !== active) onReset();
    setActive(index);
    if (scroll.current) scroll.current.scrollTop = 0;
  }

  return (
    <dialog
      ref={dialog}
      className={`community-dialog fixed inset-0 m-auto flex-col overflow-hidden rounded-[20px] border border-line bg-surface-raised p-0 text-ink shadow-[var(--shadow-modal)] open:flex ${layout === "sidebar" ? "community-dialog--wide community-dialog--sidebar h-[min(92dvh,860px)] max-h-[92dvh] w-[min(1080px,calc(100vw-24px))]" : layout === "wide" ? "community-dialog--wide max-h-[min(92dvh,900px)] w-[min(960px,calc(100vw-32px))]" : "max-h-[calc(100dvh-32px)] w-[min(560px,calc(100vw-32px))]"}`}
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
      <div
        className={`settings-body min-h-0 flex-1 ${layout === "sidebar" ? "settings-body--sidebar" : ""}`}
      >
        <nav
          className={`settings-nav ${layout === "sidebar" ? "settings-nav--sidebar" : ""}`}
        >
          <div
            className={`settings-tablist ${layout === "sidebar" ? "settings-tablist--sidebar" : ""}`}
            role="tablist"
            aria-label={title}
            aria-orientation={layout === "sidebar" ? "vertical" : "horizontal"}
          >
            {sections.map(({ label, icon: Icon }, index) => (
              <button
                type="button"
                key={label}
                id={id + "-tab-" + index}
                role="tab"
                className={`settings-tab flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-semibold text-muted aria-selected:bg-[#363955] aria-selected:text-white max-[480px]:gap-1.5 max-[480px]:px-2 max-[480px]:text-[13px] ${layout === "sidebar" ? "settings-tab--sidebar" : ""}`}
                aria-controls={id + "-page-" + index}
                aria-selected={active === index}
                ref={(node) => {
                  tabs.current[index] = node;
                }}
                tabIndex={active === index ? 0 : -1}
                onClick={() => select(index)}
                onKeyDown={(event) => {
                  const count = sections.length;
                  const forwardKey =
                    layout === "sidebar" ? "ArrowDown" : "ArrowRight";
                  const backwardKey =
                    layout === "sidebar" ? "ArrowUp" : "ArrowLeft";
                  let next: number;
                  if (event.key === forwardKey) next = (active + 1) % count;
                  else if (event.key === backwardKey)
                    next = (active + count - 1) % count;
                  else if (event.key === "Home") next = 0;
                  else if (event.key === "End") next = count - 1;
                  else return;
                  event.preventDefault();
                  select(next);
                  tabs.current[next]?.focus();
                }}
              >
                <Icon size={19} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </nav>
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
      </div>
      <p
        className="community-notice flex-none text-sm text-muted"
        role="status"
        hidden={!notice}
      >
        {notice}
      </p>
      {footer}
    </dialog>
  );
}
