import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

// Idempotency of operator events (docs/ARCHITECTURE.md, section 4). A notification and a status
// check of the same payment share the event id, so whichever comes second changes nothing.

export async function isEventRecorded(provider: string, eventId: string): Promise<boolean> {
  const event = await db.webhookEvent.findUnique({
    where: { provider_externalId: { provider, externalId: eventId } },
    select: { id: true },
  });
  return event !== null;
}

// Records the event; false when it was already recorded.
export async function recordEvent(provider: string, eventId: string): Promise<boolean> {
  try {
    await db.webhookEvent.create({ data: { provider, externalId: eventId } });
    return true;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return false;
    }
    throw error;
  }
}
