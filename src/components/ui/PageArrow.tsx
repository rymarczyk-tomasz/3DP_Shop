import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconLink } from "./IconButton";

type PageArrowProps = { rel: "prev" | "next"; href: string; label: string };

// The previous or the next page of a list.
export function PageArrow({ rel, href, label }: PageArrowProps) {
  const Icon = rel === "prev" ? ChevronLeft : ChevronRight;
  return (
    <IconLink href={href} rel={rel} label={label}>
      <Icon aria-hidden className="size-5" />
    </IconLink>
  );
}
