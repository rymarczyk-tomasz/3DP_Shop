import Link from "next/link";
import type { ReactNode } from "react";
import { FooterAccountLinks } from "@/components/shop/FooterAccountLinks";
import { LabelHeading } from "@/components/ui/Heading";
import { Logo } from "@/components/ui/Logo";
import { layoutContent } from "@/content/pl/layout";
import { shopLinks } from "@/lib/catalog/navigation";
import type { NavLink } from "@/lib/types/catalog";

const { footer } = layoutContent;

const linkClasses =
  "inline-flex min-h-tap items-center text-muted hover:underline focus-visible:underline";

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <LabelHeading className="mb-2">{title}</LabelHeading>
      <ul>{children}</ul>
    </div>
  );
}

function FooterLinks({ links }: { links: readonly NavLink[] }) {
  return links.map((link) => (
    <li key={link.href}>
      <Link href={link.href} className={linkClasses}>
        {link.label}
      </Link>
    </li>
  ));
}

export function Footer({ categories }: { categories: readonly NavLink[] }) {
  return (
    <footer className="border-t border-border pb-safe">
      <div className="page-shell grid grid-cols-2 gap-8 py-10 md:grid-cols-4">
        <div className="col-span-2 md:col-span-1">
          <Logo className="h-14" />
          <p className="mt-3 text-muted">{footer.tagline}</p>
        </div>
        <FooterColumn title={footer.shop.title}>
          <FooterLinks links={shopLinks(categories)} />
        </FooterColumn>
        <FooterColumn title={footer.account.title}>
          <FooterAccountLinks className={linkClasses} />
        </FooterColumn>
        <FooterColumn title={footer.contact.title}>
          <li className="flex min-h-tap items-center">{footer.contact.email}</li>
          <li className="flex min-h-tap items-center">{footer.contact.phone}</li>
          <li>
            <a
              href={footer.contact.allegroHref}
              target="_blank"
              rel="noopener noreferrer"
              className={linkClasses}
            >
              {footer.contact.allegroLabel}
            </a>
          </li>
        </FooterColumn>
      </div>
      <div className="border-t border-border">
        <div className="page-shell flex flex-col gap-x-6 gap-y-1 py-4 text-sm text-muted md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-x-4">
            <p>
              © {new Date().getFullYear()} {footer.company}
            </p>
            {/* Inside a sentence the link has the colour of the text around it, so it is
                underlined all the time (WCAG 1.4.1), unlike the standalone footer links. */}
            <p className="text-[13px]">
              {footer.credit.label}{" "}
              <a
                href={footer.credit.href}
                target="_blank"
                rel="noopener"
                className="inline-flex min-h-tap items-center underline underline-offset-4"
              >
                {footer.credit.name}
                <span className="sr-only"> {footer.credit.newTab}</span>
              </a>
            </p>
          </div>
          <nav aria-label={footer.legalLabel}>
            <ul className="flex flex-wrap gap-x-6">
              <FooterLinks links={footer.legal} />
            </ul>
          </nav>
        </div>
      </div>
    </footer>
  );
}
