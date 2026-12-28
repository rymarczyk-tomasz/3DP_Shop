import { ExternalLink } from "lucide-react";
import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

// A text link on its own line or next to a control: 44 px high for a finger.
export function textLinkStyles(className?: string) {
  return cn("inline-flex min-h-tap items-center text-accent-text underline", className);
}

// The same link in a narrow tile, a table cell or with an icon: it never sticks out.
export function compactLinkStyles(className?: string) {
  return textLinkStyles(cn("max-w-full gap-1 underline-offset-4", className));
}

export function TextLink({ className, ...props }: ComponentProps<typeof Link>) {
  return <Link className={textLinkStyles(className)} {...props} />;
}

type NewTabLinkProps = {
  href: string;
  label: string;
  // Read by screen readers after the label, e.g. "(otwiera się w nowej karcie)".
  hint: string;
  className?: string;
};

// A link to another site in a new tab, such as the tracking page of a parcel.
export function NewTabLink({ href, label, hint, className }: NewTabLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={compactLinkStyles(className)}
    >
      {label}
      <ExternalLink aria-hidden className="size-4 shrink-0" />
      <span className="sr-only">{hint}</span>
    </a>
  );
}
