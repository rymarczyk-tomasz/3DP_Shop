import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
import { homeContent } from "@/content/pl/home";
import { customOrderContent } from "@/content/pl/legal";

const { hero } = homeContent;

export function Hero() {
  return (
    <Card hero className="grid items-center gap-6 md:grid-cols-2 md:gap-10">
      <div>
        <Badge>{hero.eyebrow}</Badge>
        <h1 className="mt-4 font-display text-[44px] leading-[0.95] uppercase md:text-[76px]">
          {hero.headline} <span className="text-accent-text">{hero.headlineAccent}</span>
        </h1>
        <p className="mt-4 text-muted md:text-lg">{hero.description}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href={hero.primaryHref}>{hero.primaryAction}</ButtonLink>
          <ButtonLink href={customOrderContent.path} variant="secondary">
            {hero.secondaryAction}
          </ButtonLink>
        </div>
      </div>
      <div className="relative aspect-square overflow-hidden rounded-card bg-surface-2 md:aspect-5/4">
        {/* TODO(owner): hero photo, a pistol in a holder on a dark background. It goes in through
            next/image with preload, sizes="(min-width: 768px) 50vw, 100vw" and an alt text. */}
        <ImagePlaceholder className="absolute inset-0" />
      </div>
    </Card>
  );
}
