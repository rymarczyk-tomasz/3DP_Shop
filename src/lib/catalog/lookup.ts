import { notFound, permanentRedirect } from "next/navigation";
import type { PageLookup } from "@/lib/types/catalog";

export function requireFound<T>(lookup: PageLookup<T>): T {
  if (lookup.kind === "moved") {
    permanentRedirect(lookup.toPath);
  }
  if (lookup.kind === "missing") {
    notFound();
  }
  return lookup.page;
}
