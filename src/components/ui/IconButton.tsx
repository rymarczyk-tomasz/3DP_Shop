import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const variantClasses = {
  surface: "bg-surface text-text hover:bg-surface-2",
  accent: "bg-accent text-on-accent hover:brightness-110",
  ghost: "text-text hover:bg-surface-2",
};

type IconButtonStyleProps = {
  variant?: keyof typeof variantClasses;
  className?: string;
};

export function iconButtonStyles({ variant = "surface", className }: IconButtonStyleProps = {}) {
  return cn(
    "inline-flex size-tap shrink-0 items-center justify-center rounded-full",
    "disabled:cursor-not-allowed disabled:opacity-50",
    "aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
    variantClasses[variant],
    className,
  );
}

type IconButtonProps = ComponentProps<"button"> & IconButtonStyleProps & { label: string };

export function IconButton({
  label,
  variant,
  className,
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={iconButtonStyles({ variant, className })}
      {...props}
    />
  );
}

type IconLinkProps = ComponentProps<typeof Link> & IconButtonStyleProps & { label: string };

export function IconLink({ label, variant, className, ...props }: IconLinkProps) {
  return (
    <Link aria-label={label} className={iconButtonStyles({ variant, className })} {...props} />
  );
}
