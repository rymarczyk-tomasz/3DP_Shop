import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { layoutContent } from "@/content/pl/layout";
import { BackLink } from "./BackLink";
import { CheckoutSteps } from "./CheckoutSteps";
import { ThemeToggle } from "./ThemeToggle";

const { checkout, header } = layoutContent;

export function CheckoutHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg pt-safe">
      <div className="page-shell grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 py-2 lg:grid-cols-[1fr_auto_1fr]">
        <Link href="/" aria-label={header.homeLink} className="justify-self-start p-2 lg:pl-0">
          <Logo className="h-12 lg:h-16" />
        </Link>
        <div className="col-span-2 row-start-2 lg:col-span-1 lg:col-start-2 lg:row-start-1">
          <CheckoutSteps />
        </div>
        <div className="flex items-center justify-end gap-3">
          <div className="hidden sm:block">
            <BackLink href="/" label={checkout.continueShopping} />
          </div>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
