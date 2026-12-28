import { ArrowRight, Star } from "lucide-react";
import Link from "next/link";
import { SectionHeading } from "@/components/ui/Heading";
import { textLinkStyles } from "@/components/ui/TextLink";
import { homeContent } from "@/content/pl/home";
import { layoutContent } from "@/content/pl/layout";
import { customOrderContent } from "@/content/pl/legal";
import { cn } from "@/lib/cn";
import type { AllegroRating } from "@/lib/catalog/settings";

const { allegro, custom } = homeContent;

export function HomeCards({ rating }: { rating: AllegroRating | null }) {
  return (
    <section className={cn("mt-12 grid gap-4", rating && "md:grid-cols-2")}>
      <div className="rounded-card bg-accent p-6 text-on-accent md:p-9">
        <SectionHeading size="home">{custom.heading}</SectionHeading>
        <p className="mt-2">{custom.description}</p>
        <Link
          href={customOrderContent.path}
          className="mt-4 inline-flex min-h-12 items-center rounded-full bg-inverse px-6 font-bold text-on-inverse"
        >
          {custom.action}
        </Link>
      </div>
      {rating && (
        <div className="rounded-card bg-surface p-6 md:p-9">
          <p className="flex items-center gap-2 font-display text-5xl text-accent-text">
            <span className="sr-only">{allegro.scoreLabel}</span>
            {allegro.score(rating.score)}
            <Star aria-hidden className="size-9 fill-current" />
          </p>
          <p className="mt-2 font-semibold">{allegro.count(rating.count)}</p>
          <p className="mt-1 text-sm text-muted">{allegro.source}</p>
          <a
            href={layoutContent.footer.contact.allegroHref}
            target="_blank"
            rel="noopener noreferrer"
            className={textLinkStyles("mt-2 gap-1")}
          >
            {allegro.action}
            <ArrowRight aria-hidden className="size-4" />
          </a>
        </div>
      )}
    </section>
  );
}
