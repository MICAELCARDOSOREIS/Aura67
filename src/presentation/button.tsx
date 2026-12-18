import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import type { ComponentProps } from "react";

/**
 * Botão base do aura67. Classes legadas `app-button*` são mantidas como
 * ganchos (CSS/testes), mas o visual completo vive nos utilitários abaixo.
 * Alvo mínimo de 44px (primário/perigo e submit sobem para 48px no
 * mobile via states.css), foco visível ciano, contraste AA nos textos.
 * `busy` mostra um indicador, desabilita e marca aria-busy, mantendo o
 * rótulo visível para a pessoa saber o que está acontecendo.
 * Sem `type` padrão de propósito: dentro de <form> ele continua submit,
 * como os formulários atuais esperam.
 */
const buttonVariants = cva(
  [
    "ui-button app-button inline-flex min-h-11 items-center justify-center gap-2 rounded-xl",
    "text-sm font-semibold leading-5 select-none",
    "motion-safe:transition-[background-color,color,border-color,transform,box-shadow] motion-safe:duration-150",
    "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-cyan focus-visible:shadow-[0_0_0_5px_rgb(87_200_232/35%)]",
    "disabled:pointer-events-none disabled:opacity-50",
    "aria-pressed:bg-active aria-pressed:text-white",
  ].join(" "),
  {
    variants: {
      variant: {
        default:
          "app-button--primary bg-accent text-white shadow-[0_6px_16px_rgb(80_91_213/35%)] hover:bg-accent-hover active:bg-accent-hover motion-safe:active:scale-[0.98]",
        ghost:
          "app-button--ghost bg-transparent text-muted hover:bg-hover hover:text-white motion-safe:active:scale-[0.98]",
        subtle:
          "app-button--subtle bg-elevated text-ink hover:bg-hover motion-safe:active:scale-[0.98]",
        outline:
          "app-button--outline border border-line bg-transparent text-ink hover:border-accent-soft/60 hover:bg-hover motion-safe:active:scale-[0.98]",
        danger:
          "app-button--danger bg-[#b02a30] text-white shadow-[0_6px_16px_rgb(176_42_48/30%)] hover:bg-[#9c242b] motion-safe:active:scale-[0.98]",
      },
      size: {
        default: "px-4 py-2",
        sm: "px-3 py-1.5 text-[13px]",
        lg: "px-5 py-2.5 text-[15px]",
        icon: "size-11 flex-none p-0",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export type ButtonVariant = NonNullable<
  VariantProps<typeof buttonVariants>["variant"]
>;

export function Button({
  variant,
  size,
  className,
  busy = false,
  disabled,
  children,
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { busy?: boolean }) {
  return (
    <button
      data-slot="button"
      data-variant={variant ?? "default"}
      data-size={size ?? "default"}
      aria-busy={busy || undefined}
      disabled={disabled || busy}
      className={buttonVariants({ variant, size, className })}
      {...props}
    >
      {busy && (
        <LoaderCircle
          size={16}
          aria-hidden="true"
          className="flex-none motion-safe:animate-spin"
        />
      )}
      {children}
    </button>
  );
}
