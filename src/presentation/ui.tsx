"use client";
/**
 * Biblioteca de apresentação do aura67 (identidade roxo/ciano própria).
 * Só apresentação: nenhum estado de domínio, nenhuma chamada de rede.
 * Tokens vêm do @theme de app/style.css (rail/sidebar/chat/elevated/hover/
 * active/input/faint/quiet/accent/cyan...). Alvos de toque ≥44px
 * (primários ≥48px no mobile, via states.css), foco visível ciano,
 * transições apenas com motion-safe (reduced-motion ok). Textos sempre
 * em português claro, sem termos técnicos de depuração.
 */
import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactElement,
  type Ref,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  LoaderCircle,
  RotateCcw,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { Button } from "./button";

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

/** Foco visível único da casa: anel ciano de alto contraste sobre fundo escuro. */
export const focusRing =
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-cyan " +
  "focus-visible:shadow-[0_0_0_5px_rgb(87_200_232/35%)]";

/* ------------------------------------------------------------------ Avatar */

export type Presence =
  "Online" | "Ausente" | "Ocupado" | "Invisível" | "Offline";

export const presenceMeta: Record<Presence, { dot: string; label: string }> = {
  Online: { dot: "bg-green", label: "Disponível" },
  Ausente: { dot: "bg-[#f5b544]", label: "Ausente" },
  Ocupado: { dot: "bg-red", label: "Ocupado" },
  Invisível: { dot: "bg-faint", label: "Invisível" },
  Offline: { dot: "bg-faint", label: "Desconectado" },
};

/** Primeira letra visível do nome (respeita grafemas/emoji), maiúscula. */
export function avatarInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return "?";
  const first = Array.from(clean)[0] ?? "?";
  return first.toLocaleUpperCase("pt-BR");
}

/** Gradientes roxo/ciano determinísticos por nome (sem assets de terceiros). */
const avatarTones = [
  "bg-[linear-gradient(140deg,#5b5bd6,#7c4dff)]",
  "bg-[linear-gradient(140deg,#3d5af1,#57c8e8)]",
  "bg-[linear-gradient(140deg,#6d28d9,#3b82c4)]",
  "bg-[linear-gradient(140deg,#4f46e5,#06b6d4)]",
  "bg-[linear-gradient(140deg,#7c3aed,#db2777)]",
  "bg-[linear-gradient(140deg,#2563eb,#7c4dff)]",
] as const;

export function avatarTone(name: string): string {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return avatarTones[hash % avatarTones.length];
}

const avatarSizes = {
  xs: "size-7 text-[11px]",
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-12 text-base",
  xl: "size-[68px] text-2xl",
} as const;

export function StatusDot({
  status,
  className,
}: {
  status: Presence;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "inline-block size-2.5 flex-none rounded-full ring-2 ring-sidebar",
        presenceMeta[status].dot,
        className,
      )}
    />
  );
}

export function Avatar({
  name,
  src,
  status,
  size = "md",
  speaking = false,
  decorative = false,
  className,
}: {
  name: string;
  src?: string;
  status?: Presence;
  size?: keyof typeof avatarSizes;
  speaking?: boolean;
  /** true quando o nome já está em texto ao lado (evita leitura duplicada). */
  decorative?: boolean;
  className?: string;
}) {
  const label = status ? `${name} · ${presenceMeta[status].label}` : name;
  return (
    <span
      className={cx(
        "avatar relative inline-grid flex-none select-none place-items-center rounded-full font-bold text-white",
        avatarSizes[size],
        !src && avatarTone(name),
        speaking &&
          "ring-2 ring-cyan ring-offset-2 ring-offset-chat motion-safe:transition-shadow",
        className,
      )}
      title={!decorative && status ? label : undefined}
      data-presence={status}
      {...(decorative
        ? { "aria-hidden": true }
        : { role: "img", "aria-label": label })}
    >
      {src ? (
        // Foto de perfil vem como data URL do próprio usuário; sem otimizador.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          alt=""
          src={src}
          className="size-full rounded-full object-cover"
          draggable={false}
        />
      ) : (
        <span aria-hidden="true">{avatarInitials(name)}</span>
      )}
      {status && (
        <StatusDot
          status={status}
          className="absolute -bottom-0.5 -right-0.5 size-3"
        />
      )}
    </span>
  );
}

/* -------------------------------------------------------------- IconButton */

const iconButtonVariants = {
  ghost:
    "text-quiet hover:bg-hover hover:text-white aria-pressed:bg-active aria-pressed:text-white",
  subtle:
    "bg-elevated text-muted hover:bg-hover hover:text-white aria-pressed:bg-accent aria-pressed:text-white",
  primary: "bg-accent text-white hover:bg-accent-hover",
  danger: "bg-[#b02a30] text-white hover:bg-[#9c242b]",
  rail: "rounded-full bg-elevated text-quiet hover:rounded-2xl hover:bg-accent hover:text-white aria-pressed:rounded-2xl aria-pressed:bg-accent aria-pressed:text-white",
} as const;

/**
 * Botão só de ícone: `label` vira aria-label E tooltip (title), sempre
 * em português claro (ex.: "Fechar fila de música"). Alvo mínimo de
 * 44×44px; variantes primary/danger sobem para 48px no mobile.
 * `badge` é contador visual (inclua a contagem no label).
 */
export function IconButton({
  label,
  tooltip,
  variant = "ghost",
  badge,
  className,
  children,
  type = "button",
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "title"> & {
  ref?: Ref<HTMLButtonElement>;
  label: string;
  tooltip?: string;
  variant?: keyof typeof iconButtonVariants;
  badge?: number;
}) {
  return (
    <button
      type={type}
      data-variant={variant}
      aria-label={label}
      title={tooltip ?? label}
      className={cx(
        "ui-icon-button relative inline-grid size-11 flex-none place-items-center rounded-xl",
        "motion-safe:transition-[background-color,color,border-radius,transform] motion-safe:duration-150",
        "motion-safe:active:scale-95 disabled:pointer-events-none disabled:opacity-45",
        focusRing,
        iconButtonVariants[variant],
        className,
      )}
      {...props}
    >
      {children}
      {badge !== undefined && badge > 0 && (
        <span
          aria-hidden="true"
          className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-[#b02a30] px-1 text-[11px] font-bold leading-5 text-white ring-2 ring-rail"
        >
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </button>
  );
}

/* ------------------------------------------------------------------- Badge */

const badgeTones = {
  neutral: "border-line bg-elevated text-quiet",
  accent: "border-accent/50 bg-accent/25 text-[#c9cdff]",
  cyan: "border-cyan/40 bg-cyan/15 text-[#a5e3f5]",
  success: "border-[#367a5b] bg-[#1d3329] text-[#a4e5cd]",
  warning: "border-[#8a6a2f] bg-[#38301c] text-[#f5d9a0]",
  danger: "border-[#a94752] bg-[#3c2328] text-[#ffc2b8]",
  live: "border-transparent bg-[#b02a30] text-white",
} as const;

export function Badge({
  tone = "neutral",
  pulse = false,
  className,
  children,
}: {
  tone?: keyof typeof badgeTones;
  pulse?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex flex-none items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide",
        badgeTones[tone],
        className,
      )}
    >
      {pulse && (
        <span
          aria-hidden="true"
          className="size-1.5 rounded-full bg-current motion-safe:animate-pulse"
        />
      )}
      {children}
    </span>
  );
}

/* ----------------------------------------------------------- SectionHeader */

export function SectionHeader({
  title,
  description,
  icon: Icon,
  count,
  action,
  as: Heading = "h3",
  id,
  className,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  count?: number;
  action?: ReactNode;
  as?: "h2" | "h3" | "h4";
  id?: string;
  className?: string;
}) {
  return (
    <div className={cx("flex min-w-0 items-start gap-2.5", className)}>
      {Icon && (
        <span
          aria-hidden="true"
          className="mt-0.5 grid size-8 flex-none place-items-center rounded-lg bg-accent/25 text-accent-soft"
        >
          <Icon size={17} />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <Heading
          id={id}
          className="m-0 flex flex-wrap items-center gap-2 text-base font-bold leading-6 text-ink"
        >
          {title}
          {count !== undefined && (
            <>
              <span aria-hidden="true">
                <Badge tone="accent">{count}</Badge>
              </span>
              <span className="sr-only">
                {`, ${count} ${count === 1 ? "item" : "itens"}`}
              </span>
            </>
          )}
        </Heading>
        {description && (
          <p className="m-0 mt-0.5 text-sm leading-5 text-muted">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

/* -------------------------------------------------------------------- Card */

export function Card({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cx(
        "min-w-0 rounded-2xl border border-line bg-sidebar/60 p-4 shadow-[0_1px_0_rgb(255_255_255/3%)_inset]",
        className,
      )}
      {...props}
    >
      {children}
    </section>
  );
}

/* ---------------------------------------------------------------- Skeleton */

export function Skeleton({
  className,
  circle = false,
}: {
  className?: string;
  circle?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "skeleton block bg-hover motion-safe:animate-pulse",
        circle ? "rounded-full" : "rounded-lg",
        className,
      )}
    />
  );
}

/** Linhas de carregamento com anúncio único para leitor de tela. */
export function SkeletonRows({
  rows = 4,
  label = "Carregando…",
  className,
}: {
  rows?: number;
  label?: string;
  className?: string;
}) {
  return (
    <div
      {...(label
        ? { role: "status", "aria-busy": true, "aria-label": label }
        : { "aria-hidden": true })}
      className={cx("grid gap-2", className)}
    >
      {label && <span className="sr-only">{label}</span>}
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          aria-hidden="true"
          className="flex min-h-12 items-center gap-3 p-1"
        >
          <Skeleton circle className="size-10 flex-none" />
          <div className="grid flex-1 gap-1.5">
            <Skeleton className={cx("h-3.5", i % 2 ? "w-2/5" : "w-3/5")} />
            <Skeleton className="h-3 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------- Empty/Error/Notice */

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  illustration,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  illustration?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cx(
        "grid justify-items-center gap-2 rounded-2xl border border-dashed border-line",
        "bg-[radial-gradient(420px_180px_at_50%_0%,rgb(88_101_242/16%),transparent)] bg-sidebar/50 px-5 py-8 text-center",
        className,
      )}
    >
      {illustration ??
        (Icon && (
          <span
            aria-hidden="true"
            className="grid size-14 place-items-center rounded-2xl bg-accent/25 text-accent-soft"
          >
            <Icon size={26} />
          </span>
        ))}
      <h3 className="m-0 mt-1 text-base font-bold text-ink [text-wrap:balance]">
        {title}
      </h3>
      {description && (
        <p className="m-0 max-w-md text-sm leading-6 text-muted [text-wrap:pretty]">
          {description}
        </p>
      )}
      {action && (
        <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>
      )}
    </div>
  );
}

export function ErrorState({
  title = "Algo não carregou",
  message,
  onRetry,
  retryLabel = "Tentar novamente",
  busy = false,
  className,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  busy?: boolean;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cx(
        "grid justify-items-center gap-2 rounded-2xl border border-[#a94752]/60 bg-[#3c2328]/50 px-5 py-7 text-center",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="grid size-12 place-items-center rounded-2xl bg-[#3c2328] text-[#ffc2b8]"
      >
        <XCircle size={24} />
      </span>
      <h3 className="m-0 text-base font-bold text-ink [text-wrap:balance]">
        {title}
      </h3>
      {message && (
        <p className="m-0 max-w-md text-sm leading-6 text-[#f0c9c2] [text-wrap:pretty]">
          {message}
        </p>
      )}
      {onRetry && (
        <Button
          type="button"
          variant="ghost"
          className="mt-1 border border-line bg-elevated"
          busy={busy}
          onClick={onRetry}
        >
          {!busy && <RotateCcw size={16} aria-hidden="true" />}
          {busy ? "Tentando de novo…" : retryLabel}
        </Button>
      )}
    </div>
  );
}

const noticeTones = {
  info: {
    box: "border-line bg-elevated text-muted",
    icon: Info,
    iconClass: "text-cyan",
  },
  success: {
    box: "border-[#367a5b] bg-[#1d3329] text-[#c9f2df]",
    icon: CheckCircle2,
    iconClass: "text-[#7fdcae]",
  },
  warning: {
    box: "border-[#8a6a2f] bg-[#38301c] text-[#f5e3ba]",
    icon: AlertTriangle,
    iconClass: "text-[#f5d9a0]",
  },
  error: {
    box: "border-[#a94752] bg-[#3c2328] text-[#ffd9d2]",
    icon: XCircle,
    iconClass: "text-[#ffc2b8]",
  },
} as const;

/**
 * Apresentação única de avisos (o mecanismo de notice existente continua
 * sendo a fonte; aqui só padronizamos visual + live region).
 */
export function Notice({
  tone = "info",
  action,
  className,
  children,
}: {
  tone?: keyof typeof noticeTones;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const meta = noticeTones[tone];
  const Icon = meta.icon;
  const assertive = tone === "error";
  return (
    <div
      role={assertive ? "alert" : "status"}
      aria-live={assertive ? "assertive" : "polite"}
      aria-atomic="true"
      className={cx(
        "ui-notice flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-xl border px-3 py-2.5 text-sm leading-5",
        meta.box,
        className,
      )}
    >
      <Icon
        size={17}
        aria-hidden="true"
        className={cx("flex-none", meta.iconClass)}
      />
      <span className="min-w-0 flex-1">{children}</span>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------- Field */

export const inputClass =
  "ui-field-control min-h-11 w-full min-w-0 rounded-xl border border-line bg-input px-3 py-2 text-[15px] text-ink " +
  "placeholder:text-faint motion-safe:transition-[border-color,box-shadow] motion-safe:duration-150 " +
  "hover:border-[#4a4d5c] focus-visible:border-cyan focus-visible:outline-3 " +
  "focus-visible:outline-offset-1 focus-visible:outline-cyan focus-visible:ring-4 focus-visible:ring-cyan/25 " +
  "disabled:cursor-not-allowed disabled:opacity-50 " +
  "aria-[invalid=true]:border-[#e06c75] aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-[#e06c75]/30";

export function Input({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx(inputClass, className)} {...props} />;
}

export function Select({
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cx(inputClass, "pr-9", className)} {...props} />;
}

export function Textarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(inputClass, className)} {...props} />;
}

/**
 * Rótulo + ajuda + erro associados ao controle filho (aria-describedby /
 * aria-invalid injetados via clone). O filho deve ser um único controle.
 */
export function Field({
  label,
  hint,
  error,
  counter,
  hideLabel = false,
  className,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  counter?: string;
  hideLabel?: boolean;
  className?: string;
  children: ReactElement<{
    id?: string;
    required?: boolean;
    "aria-describedby"?: string;
    "aria-invalid"?: boolean;
  }>;
}) {
  const uid = useId();
  const controlId = children.props.id ?? `field-${uid}`;
  const hintId = hint && !error ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [children.props["aria-describedby"], hintId, errorId]
    .filter(Boolean)
    .join(" ");
  const control = isValidElement(children)
    ? cloneElement(children, {
        id: controlId,
        "aria-describedby": describedBy || undefined,
        "aria-invalid": error ? true : children.props["aria-invalid"],
      })
    : children;
  return (
    <div className={cx("grid min-w-0 gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label
          htmlFor={controlId}
          className={cx(
            "text-sm font-semibold text-ink",
            hideLabel && "sr-only",
          )}
        >
          {label}
          {children.props.required && (
            <>
              <span aria-hidden="true" className="text-[#ffc2b8]">
                {" *"}
              </span>
              <span className="sr-only"> (obrigatório)</span>
            </>
          )}
        </label>
        {counter && (
          <span className="text-xs tabular-nums text-quiet">{counter}</span>
        )}
      </div>
      {control}
      {hint && !error && (
        <p id={hintId} className="m-0 text-[13px] leading-5 text-quiet">
          {hint}
        </p>
      )}
      {error && (
        <p
          id={errorId}
          role="alert"
          className="m-0 flex items-start gap-1.5 text-[13px] font-medium leading-5 text-[#ffc2b8]"
        >
          <AlertTriangle
            size={15}
            aria-hidden="true"
            className="mt-0.5 flex-none"
          />
          {error}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ ConfirmDialog */

/**
 * Confirmação destrutiva clara sobre <dialog> nativo: foco inicial no
 * Cancelar (opção segura), Esc/clique fora cancelam, foco retorna ao
 * elemento que abriu. Controlado por `open`. No celular é folha inferior
 * (.bottom-sheet de states.css: largura total, encostada embaixo, alça
 * decorativa e área segura); no desktop, cartão flutuante. Ações com
 * alvo mínimo de 48px.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancelar",
  tone = "danger",
  busy = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const uid = useId();
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      opener.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      el.showModal();
      cancel.current?.focus();
    } else if (!open && el.open) {
      el.close();
      opener.current?.focus();
    }
  }, [open]);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${uid}-title`}
      aria-describedby={`${uid}-description`}
      aria-busy={busy || undefined}
      className="bottom-sheet ui-confirm-dialog sm:max-w-[420px]"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div aria-hidden="true" className="bottom-sheet__handle" />
      <div className="grid gap-3">
        <span
          aria-hidden="true"
          className={cx(
            "grid size-12 place-items-center rounded-2xl",
            tone === "danger"
              ? "bg-[#3c2328] text-[#ffc2b8]"
              : "bg-accent/25 text-accent-soft",
          )}
        >
          <AlertTriangle size={24} />
        </span>
        <h2 id={`${uid}-title`} className="m-0 text-lg font-bold leading-7">
          {title}
        </h2>
        <p
          id={`${uid}-description`}
          className="m-0 text-sm leading-6 text-muted"
        >
          {description}
        </p>
        <div className="ui-confirm-actions mt-1 flex flex-wrap justify-end gap-2 max-[480px]:[&>button]:flex-1">
          <Button
            ref={cancel}
            type="button"
            variant="ghost"
            className="min-h-12 min-w-12 border border-line bg-hover px-4"
            disabled={busy}
            onClick={onClose}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={tone === "danger" ? "danger" : "default"}
            className="min-h-12 min-w-12 px-4"
            busy={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}

/* -------------------------------------------------------------- Misc bits */

export function Spinner({ label = "Carregando…" }: { label?: string }) {
  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 text-sm text-muted"
    >
      <LoaderCircle
        size={18}
        aria-hidden="true"
        className="text-accent-soft motion-safe:animate-spin"
      />
      {label || <span className="sr-only">Carregando…</span>}
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-md border border-line bg-elevated px-1.5 py-0.5 font-sans text-[11px] font-semibold text-quiet shadow-[0_2px_0_rgb(0_0_0/35%)]">
      {children}
    </kbd>
  );
}

/* --------------------------------------------------------- Toast e folha */

/**
 * Aviso flutuante transitório (toast): visual de .state-toast, com live
 * region educada (assertiva só para erro). Quem chama decide quando
 * mostrar/esconder; o texto deve ser curto e em português claro.
 */
export function Toast({
  tone = "info",
  action,
  className,
  children,
}: {
  tone?: keyof typeof noticeTones;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const meta = noticeTones[tone];
  const Icon = meta.icon;
  const assertive = tone === "error";
  return (
    <div
      role={assertive ? "alert" : "status"}
      aria-live={assertive ? "assertive" : "polite"}
      aria-atomic="true"
      className={cx(
        "state-toast",
        `state-toast--${tone}`,
        "flex flex-wrap items-center gap-x-2.5 gap-y-1.5",
        className,
      )}
    >
      <Icon
        size={17}
        aria-hidden="true"
        className={cx("flex-none", meta.iconClass)}
      />
      <span className="min-w-0 flex-1">{children}</span>
      {action}
    </div>
  );
}

/**
 * Folha inferior reutilizável sobre <dialog> nativo: encosta embaixo no
 * mobile, vira cartão centrado no desktop (CSS .bottom-sheet em
 * states.css). Esc e clique fora fecham, o foco vai para o botão
 * Fechar e retorna a quem abriu. Controlada por `open`.
 */
export function BottomSheet({
  open,
  title,
  description,
  closeLabel = "Fechar",
  footer,
  className,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  closeLabel?: string;
  footer?: ReactNode;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const uid = useId();
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      opener.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      el.showModal();
      close.current?.focus();
    } else if (!open && el.open) {
      el.close();
      opener.current?.focus();
    }
  }, [open]);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${uid}-title`}
      aria-describedby={description ? `${uid}-description` : undefined}
      className={cx("bottom-sheet", className)}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div aria-hidden="true" className="bottom-sheet__handle" />
      <div className="bottom-sheet__header">
        <div className="min-w-0 flex-1">
          <h2 id={`${uid}-title`}>{title}</h2>
          {description && (
            <p
              id={`${uid}-description`}
              className="m-0 mt-1 text-sm leading-6 text-muted [text-wrap:pretty]"
            >
              {description}
            </p>
          )}
        </div>
        <IconButton ref={close} label={closeLabel} onClick={onClose}>
          <X size={20} aria-hidden="true" />
        </IconButton>
      </div>
      <div className="bottom-sheet__body">{children}</div>
      {footer && <div className="bottom-sheet__footer">{footer}</div>}
    </dialog>
  );
}
