import { User } from "lucide-react";
import Link from "next/link";
import { layoutContent } from "@/content/pl/layout";

// Stage 8 turns this into a client island with the session state, without reading cookies in
// the layout.
export function AccountLink() {
  return (
    <Link
      href="/logowanie"
      className="inline-flex h-tap items-center gap-2 rounded-full bg-surface px-4 font-semibold hover:bg-surface-2"
    >
      <User aria-hidden className="size-5" />
      <span className="hidden xl:inline">{layoutContent.header.login}</span>
      <span className="sr-only xl:hidden">{layoutContent.header.login}</span>
    </Link>
  );
}
