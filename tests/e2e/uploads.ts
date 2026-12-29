import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

// Where the app under test keeps uploaded photos: away from the developer's own uploads/ folder.
export const e2eUploadsDir = path.join(os.tmpdir(), "3dp-shop-e2e-uploads");

// A plain photo stored the way the panel does it. Returns its address in the shop.
export async function storePhoto(background: string): Promise<string> {
  const key = `products/${randomBytes(16).toString("hex")}.webp`;
  const file = path.join(e2eUploadsDir, key);
  await mkdir(path.dirname(file), { recursive: true });
  const photo = sharp({ create: { width: 1600, height: 1200, channels: 3, background } });
  await writeFile(file, await photo.webp().toBuffer());
  return `/media/${key}`;
}
