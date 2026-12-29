import { newsletterContent } from "@/content/pl/newsletter";
import { emailHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { LinkEmail } from "@/lib/email/components";
import { sendEmail } from "@/lib/email/render";
import { describeDeliveryError } from "@/lib/notifications/orders";
import { confirmationUrl, unsubscribeUrl } from "@/lib/newsletter/links";
import { findSubscriber, oldestRequest } from "@/lib/newsletter/subscription";

const { confirm, unsubscribe } = newsletterContent.emails;

const maxAttempts = 6;
// A younger attempt may still be talking to the mail server.
const staleAttemptMs = 2 * 60 * 1000;
const batchSize = 50;

const waiting = (now: Date) => ({
  confirmedAt: null,
  confirmationSentAt: null,
  requestedAt: { gt: oldestRequest(now) },
});

type Waiting = { id: string; email: string; confirmationAttempts: number };

// Whoever raises the counter first sends the e-mail, so two senders never send it twice.
async function deliver({ id, email, confirmationAttempts }: Waiting, now: Date): Promise<boolean> {
  const { count } = await db.newsletterSubscriber.updateMany({
    where: { ...waiting(now), id, confirmationAttempts },
    data: { confirmationAttempts: { increment: 1 } },
  });
  if (count === 0) return false;
  try {
    await sendEmail(email, confirm.subject, <LinkEmail {...confirm} url={confirmationUrl(id)} />);
    await db.newsletterSubscriber.updateMany({
      where: { id },
      data: { confirmationSentAt: new Date() },
    });
    return true;
  } catch (error) {
    console.error(`[newsletter] confirmation not sent: ${describeDeliveryError(error)}`);
    return false;
  }
}

const waitingFields = { id: true, email: true, confirmationAttempts: true } as const;

// Right after the order of a guest who ticked the box. Nothing to send when the address is on the
// list already.
export async function sendNewsletterConfirmation(email: string, now = new Date()): Promise<void> {
  const guest = await db.newsletterSubscriber.findFirst({
    where: { ...waiting(now), emailHmac: emailHmac(email), confirmationAttempts: 0 },
    select: waitingFields,
  });
  if (guest) await deliver(guest, now);
}

// Part of the retry-post-payment job.
export async function retryNewsletterConfirmations(
  now: Date,
): Promise<{ newsletterConfirmations: number }> {
  const due = await db.newsletterSubscriber.findMany({
    where: {
      ...waiting(now),
      confirmationAttempts: { lt: maxAttempts },
      updatedAt: { lte: new Date(now.getTime() - staleAttemptMs) },
    },
    orderBy: { updatedAt: "asc" },
    take: batchSize,
    select: waitingFields,
  });
  let newsletterConfirmations = 0;
  for (const guest of due) {
    if (await deliver(guest, now)) newsletterConfirmations += 1;
  }
  return { newsletterConfirmations };
}

// Asked for on /newsletter. Says nothing to the caller about whether the address is on the list.
export async function sendUnsubscribeLink(email: string): Promise<void> {
  const subscriber = await findSubscriber(email);
  if (!subscriber) return;
  await sendEmail(
    email,
    unsubscribe.subject,
    <LinkEmail {...unsubscribe} url={unsubscribeUrl(subscriber)} />,
  );
}
