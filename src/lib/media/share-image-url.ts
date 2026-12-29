import { mediaKeyOf, mediaUrl } from "@/lib/media/media-url";

// The copy of a photo for a link shared on a social network: 1200 x 630 with the whole photo in it
// (docs/SEO.md, section 3). src/lib/media/share-image.ts makes it.

export const shareFolder = "share";
export const shareImageSize = { width: 1200, height: 630 };

export const shareKeyOf = (file: string) => `${shareFolder}/${file}`;

// "/media/products/<file>" → "/media/share/<file>". Null for a picture outside the storage.
export function shareImageUrl(url: string): string | null {
  const file = mediaKeyOf(url)?.split("/")[1];
  return file ? mediaUrl(shareKeyOf(file)) : null;
}
