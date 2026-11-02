import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { layoutContent } from "@/content/pl/layout";
import { BackLink } from "./BackLink";

const { auth, header } = layoutContent;

export function AuthHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg pt-safe">
      <div className="page-shell flex items-center justify-between gap-4 py-2">
        <Link href="/" aria-label={header.homeLink} className="p-2 pl-0">
          <Logo className="h-12 lg:h-16" />
        </Link>
        <BackLink href="/" label={auth.backToShop} />
      </div>
    </header>
  );
}
