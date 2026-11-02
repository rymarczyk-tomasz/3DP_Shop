import Image from "next/image";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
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
        <Image
          src={hero.imageSrc}
          alt={hero.imageAlt}
          fill
          preload
          sizes="(min-width: 768px) 50vw, 100vw"
          className="object-cover"
        />
      </div>
    </Card>
  );
}
