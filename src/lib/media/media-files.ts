import { Prisma } from "@/generated/prisma/client";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { db } from "@/lib/db";
import { mediaKeyOf, mediaUrl } from "@/lib/media/media-url";
import { shareKeyOf } from "@/lib/media/share-image-url";
import { processImage } from "@/lib/media/process-image";
import { removeEach } from "@/lib/media/remove-each";
import { homeHeroKey } from "@/lib/settings/home-hero";
import { getStorage, newFileKey, type FileStorage, type PublicMediaFolder } from "@/lib/storage";
import type { UploadedMedia } from "@/lib/types/media";

// How long an uploaded photo waits for the form it was added to.
export const unusedMediaMs = 24 * 60 * 60 * 1000;

// Saves one photo. The row comes first: when the file cannot be written, the retention job
// removes the row, and no file is ever left without one.
export async function storeImage(
  bytes: Uint8Array,
  folder: PublicMediaFolder,
  actor: AuditActor,
): Promise<UploadedMedia> {
  const image = await processImage(bytes);
  const storage = await getStorage();
  const key = newFileKey(folder);
  const size = { width: image.width, height: image.height, bytes: image.data.byteLength };

  await db.$transaction(async (tx) => {
    const { id } = await tx.mediaFile.create({ data: { key, ...size } });
    await recordAudit(tx, actor, {
      action: "media.upload",
      entityType: "MediaFile",
      entityId: id,
      after: { folder, ...size },
    });
  });
  await storage.put(key, image.data);
  return { url: mediaUrl(key), width: image.width, height: image.height };
}

// Holds the files of a form until its transaction ends, so the retention job cannot remove one
// between the check and the save. False when a file does not exist or is not the shop's own.
export async function lockMediaFiles(
  tx: Prisma.TransactionClient,
  urls: readonly string[],
  folder: PublicMediaFolder,
): Promise<boolean> {
  const keys = [...new Set(urls)].map(mediaKeyOf);
  if (keys.some((key) => !key?.startsWith(`${folder}/`))) return false;
  if (keys.length === 0) return true;
  // In one order everywhere, so two saves never wait for each other.
  const rows = await tx.$queryRaw<{ key: string }[]>`
    SELECT "key" FROM "MediaFile" WHERE "key" = ANY(${keys}::text[]) AND "deletingAt" IS NULL
    ORDER BY "key" FOR SHARE`;
  return rows.length === keys.length;
}

// The setting of the home page, if it shows the photo at this address.
const homePhotoRow = (url: Prisma.Sql) => Prisma.sql`
  SELECT 1 FROM "StoreSetting"
  WHERE "key" = ${homeHeroKey} AND strpos("value"::text, ${url}) > 0`;

async function isUsed(tx: Prisma.TransactionClient, key: string): Promise<boolean> {
  const url = mediaUrl(key);
  if ((await tx.productImage.count({ where: { url } })) > 0) return true;
  if ((await tx.category.count({ where: { imageUrl: url } })) > 0) return true;
  const settings = await tx.$queryRaw<unknown[]>(homePhotoRow(Prisma.sql`${url}`));
  if (settings.length > 0) return true;
  // The cover of an article or a photo inside its text. The key is random, so finding it in the
  // text of the JSON is enough.
  const articles = await tx.$queryRaw<unknown[]>`
    SELECT 1 FROM "Article"
    WHERE "coverUrl" = ${url} OR strpos("bodyRich"::text, ${url}) > 0 LIMIT 1`;
  return articles.length > 0;
}

// Under the row lock and in a transaction of its own, so a form can never save a file that is
// already on its way out. The check runs after the lock is taken, so it sees the save that held
// the file until now.
async function claimForDeletion(id: string, now: Date): Promise<string | null> {
  return db.$transaction(async (tx) => {
    const [file] = await tx.$queryRaw<{ key: string }[]>`
      SELECT "key" FROM "MediaFile" WHERE "id" = ${id} FOR UPDATE SKIP LOCKED`;
    if (!file || (await isUsed(tx, file.key))) return null;
    await tx.mediaFile.update({ where: { id }, data: { deletingAt: now } });
    return file.key;
  });
}

// The file goes before the row: when it fails, the row stays for the next run.
async function removeIfUnused(id: string, storage: FileStorage, now: Date): Promise<boolean> {
  const key = await claimForDeletion(id, now);
  if (!key) return false;
  await storage.remove(key);
  await storage.remove(shareKeyOf(key.split("/")[1]!));
  await db.mediaFile.deleteMany({ where: { id } });
  return true;
}

// Photos of forms that were never saved, and photos taken off a product or out of an article. Part
// of the daily retention job.
export async function removeUnusedMedia(now = new Date()): Promise<number> {
  const candidates = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "MediaFile" "file"
    WHERE "createdAt" < ${new Date(now.getTime() - unusedMediaMs)}
      AND NOT EXISTS (SELECT 1 FROM "ProductImage" WHERE "url" = ${mediaUrl("")} || "file"."key")
      AND NOT EXISTS (SELECT 1 FROM "Category" WHERE "imageUrl" = ${mediaUrl("")} || "file"."key")
      AND NOT EXISTS (${homePhotoRow(Prisma.sql`${mediaUrl("")} || "file"."key"`)})
      AND NOT EXISTS (
        SELECT 1 FROM "Article" WHERE "coverUrl" = ${mediaUrl("")} || "file"."key"
          OR strpos("bodyRich"::text, ${mediaUrl("")} || "file"."key") > 0)
    ORDER BY "createdAt"`;
  if (candidates.length === 0) return 0;

  const storage = await getStorage();
  return removeEach(candidates, ({ id }) => removeIfUnused(id, storage, now));
}
