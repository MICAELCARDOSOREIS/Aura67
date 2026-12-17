import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none focus-visible:ring-2",
  {
    variants: {
      variant: {
        default: "bg-violet-600 hover:bg-violet-500 text-white p-3",
        ghost: "hover:bg-white/10 p-2",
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
