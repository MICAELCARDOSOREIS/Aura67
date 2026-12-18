import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";
const buttonVariants = cva(
  "app-button inline-flex items-center justify-center gap-2 rounded-xl text-sm font-medium disabled:opacity-50 disabled:pointer-events-none",
  {
    variants: {
      variant: {
        default: "app-button--primary",
        ghost: "app-button--ghost",
      },
    },
    defaultVariants: { variant: "default" },
  },
);
export function Button({
  variant,
  className,
  ...props
}: ComponentProps<"button"> & { variant?: "default" | "ghost" }) {
  return (
    <button
      data-slot="button"
      className={buttonVariants({ variant, className })}
      {...props}
    />
  );
}
