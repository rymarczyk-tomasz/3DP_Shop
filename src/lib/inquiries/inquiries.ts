import type { Prisma } from "@/generated/prisma/client";
import { emailHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { removeInquiryPhotos, storeInquiryPhotos } from "@/lib/inquiries/photos";
import type { ProcessedImage } from "@/lib/media/process-image";
import type { InquiryData } from "@/lib/validation/inquiries";

// Questions about custom orders (CustomRequest), stage 12c.

// The photos are saved first, so an inquiry never exists without them; if it cannot be saved, they
// go away again.
export async function createInquiry(
  data: InquiryData,
  images: readonly ProcessedImage[],
): Promise<{ id: string; number: number }> {
  const photoIds = await storeInquiryPhotos(images);
  try {
    return await db.$transaction(async (tx) => {
      const inquiry = await tx.customRequest.create({
        data: { ...data, emailHmac: emailHmac(data.email) },
        select: { id: true, number: true },
      });
      const { count } = await tx.requestAttachment.updateMany({
        where: { id: { in: photoIds }, requestId: null },
        data: { requestId: inquiry.id },
      });
      if (count !== photoIds.length) throw new Error("Photos of the inquiry are gone");
      return inquiry;
    });
  } catch (error) {
    await removeInquiryPhotos(photoIds);
    throw error;
  }
}

// Returns the ids for removeInquiryPhotos(), which runs once the transaction is committed: a file
// cannot come back when the database rolls back.
export async function eraseInquiries(
  tx: Prisma.TransactionClient,
  where: Prisma.CustomRequestWhereInput,
): Promise<string[]> {
  const photos = await tx.requestAttachment.findMany({
    where: { request: { is: where } },
    select: { id: true },
  });
  await tx.customRequest.deleteMany({ where });
  return photos.map(({ id }) => id);
}
