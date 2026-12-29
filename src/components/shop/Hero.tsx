import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CoverImage } from "@/components/ui/CoverImage";
import { homeContent } from "@/content/pl/home";
import type { HomeHero } from "@/lib/settings/home-hero";

export function Hero({ hero }: { hero: HomeHero }) {
  const { headline, headlineAccent, description, primary, secondary, photo } = hero;
  return (
    <Card hero className="grid items-center gap-6 md:grid-cols-2 md:gap-10">
      <div className="min-w-0">
        <Badge>{homeContent.hero.eyebrow}</Badge>
        <h1 className="mt-4 font-display text-[44px] leading-[0.95] wrap-break-word uppercase md:text-[76px]">
          {headline}
          {headlineAccent && (
            <>
              {" "}
              <span className="text-accent-text">{headlineAccent}</span>
            </>
          )}
        </h1>
        <p className="mt-4 text-muted md:text-lg">{description}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href={primary.href}>{primary.label}</ButtonLink>
          {secondary && (
            <ButtonLink href={secondary.href} variant="secondary">
              {secondary.label}
            </ButtonLink>
          )}
        </div>
      </div>
      <div className="relative aspect-square overflow-hidden rounded-card bg-surface-2 md:aspect-5/4">
        <CoverImage image={photo} sizes="(min-width: 768px) 50vw, 100vw" preload />
      </div>
    </Card>
  );
}
