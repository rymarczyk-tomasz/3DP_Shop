"use client";

import Image from "next/image";
import { useState } from "react";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
import { catalogContent } from "@/content/pl/catalog";
import { cn } from "@/lib/cn";
import type { CatalogImage } from "@/lib/types/catalog";

const { product } = catalogContent;

export function ProductGallery({ images }: { images: readonly CatalogImage[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const active = images[activeIndex];

  return (
    <section aria-label={product.galleryLabel}>
      <div className="relative aspect-square overflow-hidden rounded-hero bg-surface">
        {active ? (
          <Image
            src={active.url}
            alt={active.alt}
            fill
            preload={activeIndex === 0}
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-cover"
          />
        ) : (
          <ImagePlaceholder className="absolute inset-0" />
        )}
      </div>
      {images.length > 1 && (
        <ul className="mt-3 grid grid-cols-4 gap-3">
          {images.map((image, index) => (
            <li key={image.url}>
              <button
                type="button"
                aria-label={product.showImage(index + 1)}
                aria-current={index === activeIndex ? "true" : undefined}
                onClick={() => setActiveIndex(index)}
                className={cn(
                  "relative block aspect-square w-full overflow-hidden rounded-media bg-surface",
                  index === activeIndex && "border-2 border-accent-ui",
                )}
              >
                <Image src={image.url} alt="" fill sizes="25vw" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
