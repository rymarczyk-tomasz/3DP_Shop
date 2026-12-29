"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, type ReactElement } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { IconButton } from "@/components/ui/IconButton";
import { catalogContent } from "@/content/pl/catalog";
import type { CatalogImage } from "@/lib/types/catalog";

const { product: content } = catalogContent;

type PhotosProps = {
  images: readonly CatalogImage[];
  index: number;
  onIndexChange: (index: number) => void;
};

// Sharp enough to zoom in on a phone, and never above the largest size the shop serves
// (deviceSizes in next.config.ts). Loaded only once the viewer is open.
const photoSizes = "(min-width: 1024px) min(100vw, 150vh), 150vw";

const keySteps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };

// The photos side by side in a strip that snaps to one of them. Scrolling is the browser's own, so a
// finger swipes it and pinch zoom keeps working.
function PhotoStrip({ images, index, onIndexChange }: PhotosProps) {
  const strip = useRef<HTMLUListElement>(null);
  const openedAt = useRef(index);

  useLayoutEffect(() => {
    const list = strip.current;
    if (list) list.scrollLeft = openedAt.current * list.clientWidth;
  }, []);

  function show(next: number) {
    const list = strip.current;
    if (!list || next < 0 || next >= images.length) return;
    list.scrollTo({ left: next * list.clientWidth, behavior: "instant" });
    onIndexChange(next);
  }

  // On the document, because the focus may be on the button that closes the dialog.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const step = keySteps[event.key];
      if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      show(index + step);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  function onScroll() {
    const list = strip.current;
    if (!list || list.clientWidth === 0) return;
    // Safari scrolls past both ends and springs back.
    const position = Math.round(list.scrollLeft / list.clientWidth);
    const shown = Math.min(Math.max(position, 0), images.length - 1);
    if (shown !== index) onIndexChange(shown);
  }

  return (
    <div className="flex h-full flex-col gap-3">
      <ul
        ref={strip}
        // A scrolled area has to be reachable with the keyboard.
        tabIndex={images.length > 1 ? 0 : undefined}
        aria-label={content.galleryLabel}
        onScroll={onScroll}
        className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain -outline-offset-2 [scrollbar-width:none]"
      >
        {images.map((image, position) => (
          <li key={image.url} className="relative w-full shrink-0 snap-center snap-always">
            <Image
              src={image.url}
              alt={image.alt}
              fill
              sizes={photoSizes}
              loading={position === index ? "eager" : "lazy"}
              className="object-contain"
            />
          </li>
        ))}
      </ul>
      {images.length > 1 && (
        <div className="flex justify-center gap-3">
          <IconButton
            label={content.previousImage}
            aria-disabled={index === 0}
            onClick={() => show(index - 1)}
            className="border border-border-strong"
          >
            <ChevronLeft aria-hidden className="size-5" />
          </IconButton>
          <IconButton
            label={content.nextImage}
            aria-disabled={index === images.length - 1}
            onClick={() => show(index + 1)}
            className="border border-border-strong"
          >
            <ChevronRight aria-hidden className="size-5" />
          </IconButton>
          <p role="status" className="sr-only">
            {content.photoCount(index + 1, images.length)}
          </p>
        </div>
      )}
    </div>
  );
}

// The photos of a product on the whole screen. Closing gives the focus back to the trigger.
export function PhotoViewer({ trigger, ...photos }: PhotosProps & { trigger: ReactElement }) {
  return (
    <Dialog
      variant="screen"
      title={content.photoCount(photos.index + 1, photos.images.length)}
      trigger={trigger}
    >
      <PhotoStrip {...photos} />
    </Dialog>
  );
}
