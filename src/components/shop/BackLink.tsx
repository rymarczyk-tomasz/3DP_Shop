import { ArrowLeft } from "lucide-react";
import { TextLink } from "@/components/ui/TextLink";

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <TextLink href={href} className="gap-1 font-semibold">
      <ArrowLeft aria-hidden className="size-4 shrink-0" />
      {label}
    </TextLink>
  );
}
