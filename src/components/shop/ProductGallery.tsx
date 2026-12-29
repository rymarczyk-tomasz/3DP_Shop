"use client";

import { ZoomIn } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { PhotoViewer } from "@/components/shop/PhotoViewer";
import { CoverImage } from "@/components/ui/CoverImage";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
import { catalogContent } from "@/content/pl/catalog";
import { cn } from "@/lib/cn";
import type { CatalogImage } from "@/lib/types/catalog";

const { product } = catalogContent;

const frameStyles = "relative aspect-square overflow-hidden rounded-hero bg-surface";

export function ProductGallery({ images }: { images: readonly CatalogImage[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const active = images[activeIndex];

  return (
    <section aria-label={product.galleryLabel}>
      {active ? (
        <PhotoViewer
          images={images}
          index={activeIndex}
          onIndexChange={setActiveIndex}
          trigger={
            <button type="button" className={cn(frameStyles, "block w-full cursor-zoom-in")}>
              <CoverImage
                image={active}
                sizes="(min-width: 1024px) 50vw, 100vw"
                preload={activeIndex === 0}
              />
              <span className="absolute right-3 bottom-3 flex size-tap items-center justify-center rounded-full bg-surface text-text">
                <ZoomIn aria-hidden className="size-5" />
                <span className="sr-only">{product.enlarge}</span>
              </span>
            </button>
          }
        />
      ) : (
        <div className={frameStyles}>
          <ImagePlaceholder className="absolute inset-0" />
        </div>
      )}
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
