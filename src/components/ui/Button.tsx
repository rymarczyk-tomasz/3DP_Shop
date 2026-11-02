import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const variantClasses = {
  primary: "bg-accent text-on-accent hover:brightness-110",
  secondary: "bg-border text-text hover:bg-surface-2",
  danger: "border border-danger-border text-danger hover:bg-danger-soft",
  ghost: "text-text hover:bg-surface-2",
};

const sizeClasses = {
  sm: "min-h-tap px-4 text-sm",
  md: "min-h-12 px-6",
  lg: "min-h-14 px-8 text-lg",
};

type ButtonStyleProps = {
  variant?: keyof typeof variantClasses;
  size?: keyof typeof sizeClasses;
  className?: string;
};

export function buttonStyles({ variant = "primary", size = "md", className }: ButtonStyleProps) {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-full font-bold",
    "disabled:cursor-not-allowed disabled:opacity-50",
    variantClasses[variant],
    sizeClasses[size],
    className,
  );
}

type ButtonProps = ComponentProps<"button"> & ButtonStyleProps;

export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonStyles({ variant, size, className })} {...props} />;
}

type ButtonLinkProps = ComponentProps<typeof Link> & ButtonStyleProps;

export function ButtonLink({ variant, size, className, ...props }: ButtonLinkProps) {
  return <Link className={buttonStyles({ variant, size, className })} {...props} />;
}
