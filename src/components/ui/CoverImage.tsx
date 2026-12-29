import Image from "next/image";
import { ImagePlaceholder } from "./ImagePlaceholder";

type CoverImageProps = {
  image: { url: string; alt: string } | null | undefined;
  sizes: string;
  // For the largest photo above the fold: it goes before the scripts and the other images.
  preload?: boolean;
};

// A photo that fills its frame, or the placeholder when there is none. The frame around it is
// `relative` and sets the size and the corners.
export function CoverImage({ image, sizes, preload }: CoverImageProps) {
  if (!image) return <ImagePlaceholder className="absolute inset-0" />;
  return (
    <Image
      src={image.url}
      alt={image.alt}
      fill
      sizes={sizes}
      preload={preload}
      fetchPriority={preload ? "high" : undefined}
      className="object-cover"
    />
  );
}
