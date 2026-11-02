import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-tap items-center gap-1 font-semibold text-accent-text underline"
    >
      <ArrowLeft aria-hidden className="size-4 shrink-0" />
      {label}
    </Link>
  );
}
