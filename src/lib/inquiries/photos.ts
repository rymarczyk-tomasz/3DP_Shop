import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { ProcessedImage } from "@/lib/media/process-image";
import { removeEach } from "@/lib/media/remove-each";
import { getStorage, newFileKey } from "@/lib/storage";

// Photos of customers: private files that only the panel serves
// (src/app/api/admin/inquiries/photos). A row without an inquiry is a file to delete. It is there
// before the file, so no file is ever left without a row.

// Far longer than any upload takes, so the job never meets one that is still running.
const unattachedMs = 24 * 60 * 60 * 1000;

// Saves the photos of an inquiry that does not exist yet and returns their ids. When one cannot be
// written, none stays.
export async function storeInquiryPhotos(images: readonly ProcessedImage[]): Promise<string[]> {
  if (images.length === 0) return [];
  const storage = await getStorage();
  const photos = images.map(({ data, width, height }, sortOrder) => ({
    row: {
      id: randomUUID(),
      key: newFileKey("inquiries"),
      width,
      height,
      bytes: data.byteLength,
      sortOrder,
    },
    data,
  }));
  const ids = photos.map(({ row }) => row.id);
  await db.requestAttachment.createMany({ data: photos.map(({ row }) => row) });
  try {
    for (const { row, data } of photos) await storage.put(row.key, data);
  } catch (error) {
    await removeInquiryPhotos(ids);
    throw error;
  }
  return ids;
}

async function removeUnattached(where: Prisma.RequestAttachmentWhereInput): Promise<number> {
  const photos = await db.requestAttachment.findMany({
    where: { AND: [where, { requestId: null }] },
    orderBy: { createdAt: "asc" },
    select: { id: true, key: true },
  });
  if (photos.length === 0) return 0;
  const storage = await getStorage();
  return removeEach(photos, async ({ id, key }) => {
    await storage.remove(key);
    await db.requestAttachment.deleteMany({ where: { id } });
    return true;
  });
}

// Right after the inquiries are gone. A failure is only logged: the retention job tries again.
export async function removeInquiryPhotos(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    await removeUnattached({ id: { in: [...ids] } });
  } catch (error) {
    console.error("[inquiry] photos not removed", error instanceof Error ? error.name : "unknown");
  }
}

// Part of the daily retention job.
export const removeLeftInquiryPhotos = (now: Date) =>
  removeUnattached({ createdAt: { lt: new Date(now.getTime() - unattachedMs) } });
