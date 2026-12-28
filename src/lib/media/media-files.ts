import type { Prisma } from "@/generated/prisma/client";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { db } from "@/lib/db";
import { mediaKeyOf, mediaUrl } from "@/lib/media/media-url";
import { processImage } from "@/lib/media/process-image";
import { getStorage, newFileKey, type FileStorage, type PublicMediaFolder } from "@/lib/storage";
import type { UploadedMedia } from "@/lib/types/media";

// How long an uploaded photo waits for the form it was added to.
export const unusedMediaMs = 24 * 60 * 60 * 1000;

const cleanupBatch = 200;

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
    SELECT "key" FROM "MediaFile" WHERE "key" = ANY(${keys}::text[]) ORDER BY "key" FOR SHARE`;
  return rows.length === keys.length;
}

async function isUsed(tx: Prisma.TransactionClient, key: string): Promise<boolean> {
  const url = mediaUrl(key);
  const uses = await Promise.all([
    tx.productImage.count({ where: { url } }),
    tx.category.count({ where: { imageUrl: url } }),
  ]);
  return uses.some((count) => count > 0);
}

// One file, under its row lock. The check runs after the lock is taken, so it sees the save that
// held the file until now.
async function removeIfUnused(id: string, storage: FileStorage): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const [file] = await tx.$queryRaw<{ key: string }[]>`
      SELECT "key" FROM "MediaFile" WHERE "id" = ${id} FOR UPDATE SKIP LOCKED`;
    if (!file || (await isUsed(tx, file.key))) return false;
    // The file goes before the row: when it fails, the row stays for the next run.
    await storage.remove(file.key);
    await tx.mediaFile.delete({ where: { id } });
    return true;
  });
}

// Photos of forms that were never saved, and photos taken off a product. Part of the daily
// retention job.
export async function removeUnusedMedia(now = new Date()): Promise<number> {
  const candidates = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "MediaFile" "file"
    WHERE "createdAt" < ${new Date(now.getTime() - unusedMediaMs)}
      AND NOT EXISTS (SELECT 1 FROM "ProductImage" WHERE "url" = ${mediaUrl("")} || "file"."key")
      AND NOT EXISTS (SELECT 1 FROM "Category" WHERE "imageUrl" = ${mediaUrl("")} || "file"."key")
    ORDER BY "createdAt" LIMIT ${cleanupBatch}`;
  if (candidates.length === 0) return 0;

  const storage = await getStorage();
  let removed = 0;
  for (const { id } of candidates) {
    try {
      if (await removeIfUnused(id, storage)) removed += 1;
    } catch (error) {
      // One unreachable file must not stop the rest of the retention job.
      console.error("[media] cleanup failed", error instanceof Error ? error.name : "unknown");
    }
  }
  return removed;
}
