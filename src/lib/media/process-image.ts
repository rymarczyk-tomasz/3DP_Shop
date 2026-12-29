import sharp from "sharp";
import { Semaphore } from "@/lib/semaphore";
import {
  maxStoredSide,
  maxUploadBytes,
  maxUploadMegapixels,
  type MediaRejection,
} from "@/lib/media/limits";

export class ImageRejectedError extends Error {
  constructor(readonly reason: MediaRejection) {
    super(`Image rejected: ${reason}`);
    this.name = "ImageRejectedError";
  }
}

const maxPixels = maxUploadMegapixels * 1_000_000;

// A decoded photo takes up to 200 MB, so they go one at a time on a small server.
const processing = new Semaphore(1);

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0) =>
  signature.every((byte, index) => bytes[offset + index] === byte);

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

// The type by content, never by the name or the header of the upload. Anything else, SVG and
// PDF included, is refused before a decoder sees it.
export function sniffImageType(bytes: Uint8Array): "jpeg" | "png" | "webp" | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) return "webp";
  return null;
}

export type ProcessedImage = { data: Uint8Array; width: number; height: number };

// Decodes the photo and writes a new WebP, so nothing of the original file survives: no EXIF (GPS
// position, camera, author), no profile, no bytes hidden behind the image.
export async function processImage(bytes: Uint8Array): Promise<ProcessedImage> {
  if (bytes.byteLength > maxUploadBytes) throw new ImageRejectedError("file_too_large");
  const type = sniffImageType(bytes);
  if (!type) throw new ImageRejectedError("unsupported_type");

  return processing.run(async () => {
    try {
      const options = { failOn: "error", limitInputPixels: maxPixels } as const;
      const { format, width, height } = await sharp(bytes, {
        ...options,
        // Only the header is read here; the limit is checked below with its own message.
        limitInputPixels: false,
      }).metadata();
      if (format !== type) throw new ImageRejectedError("unsupported_type");
      if (width * height > maxPixels) throw new ImageRejectedError("too_many_pixels");

      const { data, info } = await sharp(bytes, options)
        // Turns the photo the way the camera was held, before the EXIF tag is gone.
        .autoOrient()
        .resize({
          width: maxStoredSide,
          height: maxStoredSide,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 85 })
        .timeout({ seconds: 30 })
        .toBuffer({ resolveWithObject: true });
      return { data: new Uint8Array(data), width: info.width, height: info.height };
    } catch (error) {
      if (error instanceof ImageRejectedError) throw error;
      throw new ImageRejectedError("broken");
    }
  });
}
