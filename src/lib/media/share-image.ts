import sharp from "sharp";
import { db } from "@/lib/db";
import { shareImageSize, shareKeyOf } from "@/lib/media/share-image-url";
import { Semaphore } from "@/lib/semaphore";
import { getStorage, publicMediaFolders } from "@/lib/storage";
import { themeColors } from "@/lib/theme-colors";

// The copies of photos for social networks, made on the first request and kept in the storage.

// One at a time: the originals are large.
const rendering = new Semaphore(1);

const render = async (photo: Uint8Array) =>
  new Uint8Array(
    await sharp(photo)
      .resize({ ...shareImageSize, fit: "contain", background: themeColors.light })
      .flatten({ background: themeColors.light })
      .webp({ quality: 85 })
      .timeout({ seconds: 30 })
      .toBuffer(),
  );

const findSource = (file: string) =>
  db.mediaFile.findFirst({
    where: {
      key: { in: publicMediaFolders.map((folder) => `${folder}/${file}`) },
      deletingAt: null,
    },
    select: { key: true },
  });

// `file` is the last part of the address, already checked. Null when no public photo has it.
export async function readShareImage(file: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const storage = await getStorage();
  const key = shareKeyOf(file);
  const saved = await storage.get(key);
  if (saved) return saved;
  const source = await findSource(file);
  if (!source) return null;
  return rendering.run(async () => {
    // Another request may have made it in the meantime.
    const made = await storage.get(key);
    if (made) return made;
    const photo = await storage.get(source.key);
    if (!photo) return null;
    const image = await render(photo);
    await storage.put(key, image);
    // The retention job may have removed the photo while its copy was being made. It marks the
    // photo first, so either it sees this copy or this sees the mark.
    if (!(await findSource(file))) {
      await storage.remove(key);
      return null;
    }
    return image;
  });
}
