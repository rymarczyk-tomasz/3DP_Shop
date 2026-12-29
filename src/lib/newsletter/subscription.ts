import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { ConsentType } from "@/generated/prisma/enums";
import { emailHmac, normalizeEmail } from "@/lib/crypto";
import { db } from "@/lib/db";
import { newsletterConsentVersion } from "@/lib/legal/documents";
import {
  readConfirmationToken,
  readUnsubscribeToken,
  type Subscriber,
} from "@/lib/newsletter/links";

// Who gets the newsletter (docs/SECURITY.md, section 1). An account: User.marketingConsent, because
// its address is confirmed already. A guest: a NewsletterSubscriber row with confirmedAt. Every
// change also adds a Consent row, which stays as proof. Every transaction here changes the user
// first and the row of a guest after that, so two of them never wait for each other.

type Tx = Prisma.TransactionClient;

const day = 24 * 60 * 60 * 1000;
export const confirmationLifetimeMs = 7 * day;

// The oldest request whose link still works.
export const oldestRequest = (now: Date) => new Date(now.getTime() - confirmationLifetimeMs);

type ConsentRecord = {
  granted: boolean;
  source: string;
  emailHmac: string;
  userId?: string | null;
  orderId?: string;
};

export async function recordNewsletterConsent(tx: Tx, consent: ConsentRecord): Promise<void> {
  await tx.consent.create({
    data: {
      ...consent,
      type: ConsentType.NEWSLETTER,
      documentVersion: newsletterConsentVersion,
    },
  });
}

// Another transaction may have taken the row in the meantime, so the callers look at the count.
const removeGuest = (tx: Tx, pseudonym: string) =>
  tx.newsletterSubscriber.deleteMany({ where: { emailHmac: pseudonym } });

const linkSource = "newsletter-link";

type AccountChange = { source: string; orderId?: string };

// The switch in the account, or the box at the checkout of a signed-in customer. It also settles
// whatever the same address did as a guest.
export async function setAccountNewsletter(
  tx: Tx,
  userId: string,
  granted: boolean,
  change: AccountChange,
): Promise<void> {
  const { email } = await tx.user.update({
    where: { id: userId },
    data: { marketingConsent: granted },
    select: { email: true },
  });
  const pseudonym = emailHmac(email);
  await removeGuest(tx, pseudonym);
  await recordNewsletterConsent(tx, { ...change, granted, emailHmac: pseudonym, userId });
}

// The box at the checkout of a guest. Anyone can type in any address, so nobody is on the list
// before the link in the e-mail (src/lib/newsletter/emails.tsx) is used. An address that is already
// confirmed stays as it is.
export async function requestGuestNewsletter(
  tx: Tx,
  { email, orderId, now }: { email: string; orderId: string; now: Date },
): Promise<void> {
  const pseudonym = emailHmac(email);
  await recordNewsletterConsent(tx, {
    granted: true,
    source: "checkout",
    emailHmac: pseudonym,
    orderId,
  });
  const subscribedAccounts = await tx.user.count({
    where: { email: normalizeEmail(email), emailVerified: true, marketingConsent: true },
  });
  if (subscribedAccounts > 0) return;
  // One statement, because a failed insert would end the transaction of the order.
  await tx.$executeRaw`
    INSERT INTO "NewsletterSubscriber" ("id", "email", "emailHmac", "requestedAt", "updatedAt")
    VALUES (${randomUUID()}, ${normalizeEmail(email)}, ${pseudonym}, ${now}, ${now})
    ON CONFLICT ("emailHmac") DO UPDATE SET
      "requestedAt" = ${now}, "updatedAt" = ${now},
      "confirmationSentAt" = NULL, "confirmationAttempts" = 0
    WHERE "NewsletterSubscriber"."confirmedAt" IS NULL`;
}

// Moves the subscription of a guest to the account with the same confirmed address. The lock keeps
// that address in place, and whoever deletes the row decides: after an unsubscribe there is nothing
// left to move.
async function moveToAccount(
  tx: Tx,
  email: string,
  guest: Prisma.NewsletterSubscriberWhereInput,
  source: string,
): Promise<"no_account" | "gone" | "moved"> {
  const [account] = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "user" WHERE "email" = ${normalizeEmail(email)} AND "emailVerified" FOR UPDATE`;
  if (!account) return "no_account";
  const { count } = await tx.newsletterSubscriber.deleteMany({
    where: { AND: [guest, { emailHmac: emailHmac(email) }] },
  });
  if (count === 0) return "gone";
  await setAccountNewsletter(tx, account.id, true, { source });
  return "moved";
}

// The button behind the link in the e-mail. False: the link is not ours, too old or already used up.
export async function confirmGuestNewsletter(token: string, now = new Date()): Promise<boolean> {
  const request = readConfirmationToken(token);
  if (!request) return false;
  const { id, requestedAt } = request;
  return db.$transaction(async (tx) => {
    const guest = await tx.newsletterSubscriber.findUnique({ where: { id } });
    if (!guest) return false;
    // A second click.
    if (guest.confirmedAt) return true;

    if (requestedAt <= oldestRequest(now)) return false;

    const pending = { id, confirmedAt: null };
    const source = "newsletter-confirmation";
    const move = await moveToAccount(tx, guest.email, pending, source);
    if (move !== "no_account") return move === "moved";
    const { count } = await tx.newsletterSubscriber.updateMany({
      where: pending,
      data: { confirmedAt: now },
    });
    // Someone unsubscribed or confirmed in the meantime.
    if (count === 0) return false;
    await recordNewsletterConsent(tx, { granted: true, source, emailHmac: guest.emailHmac });
    return true;
  });
}

// After a sign-in with a confirmed address: what the guest confirmed belongs to the account now, so
// the switch in the settings tells the truth.
export async function adoptGuestNewsletter(user: {
  email: string;
  emailVerified: boolean;
}): Promise<void> {
  if (!user.emailVerified) return;
  const confirmed = { emailHmac: emailHmac(user.email), confirmedAt: { not: null } };
  if ((await db.newsletterSubscriber.count({ where: confirmed })) === 0) return;
  await db.$transaction((tx) => moveToAccount(tx, user.email, confirmed, "account-linked"));
}

type Account = { id: string; email: string; marketingConsent: boolean };

// Locked before anything is read, so neither the switch nor the address can change on the way.
const lockAccounts = (tx: Tx, ids: string[]) =>
  tx.$queryRaw<Account[]>`
    SELECT "id", "email", "marketingConsent" FROM "user"
    WHERE "id" = ANY(${ids}::text[]) ORDER BY "id" FOR UPDATE`;

// The accounts a link for a guest reaches: the guest registered later, and the address is still the
// same. Every consent given in an account names both the account and the pseudonym.
async function lockAccountsOfGuest(tx: Tx, pseudonym: string): Promise<Account[]> {
  const consents = await tx.consent.findMany({
    where: { type: ConsentType.NEWSLETTER, emailHmac: pseudonym, userId: { not: null } },
    distinct: ["userId"],
    select: { userId: true },
  });
  const accounts = await lockAccounts(
    tx,
    consents.flatMap(({ userId }) => userId ?? []),
  );
  return accounts.filter(({ email }) => emailHmac(email) === pseudonym);
}

// The button behind the link of a newsletter. False only for a link that is not ours: someone who is
// not on the list any more gets the same answer as someone who just left it.
export async function unsubscribe(token: string): Promise<boolean> {
  const subscriber = readUnsubscribeToken(token);
  if (!subscriber) return false;
  await db.$transaction((tx) => removeSubscriber(tx, subscriber));
  return true;
}

async function removeSubscriber(tx: Tx, subscriber: Subscriber): Promise<void> {
  if (subscriber.kind === "account") {
    const [account] = await lockAccounts(tx, [subscriber.userId]);
    if (!account) return;
    await switchOff(tx, account);
    // The same address as a guest, when the account has not taken it over yet.
    await dropGuest(tx, emailHmac(account.email));
    return;
  }
  const pseudonym = subscriber.emailHmac;
  const switchOffAccounts = async () => {
    for (const account of await lockAccountsOfGuest(tx, pseudonym)) await switchOff(tx, account);
  };
  await switchOffAccounts();
  // No row: a sign-in may have moved it to the account a moment ago.
  if (!(await dropGuest(tx, pseudonym))) await switchOffAccounts();
}

// Records something only when it changes something, so two clicks leave one trace.
async function switchOff(tx: Tx, { id, email, marketingConsent }: Account): Promise<void> {
  if (!marketingConsent) return;
  await tx.user.update({ where: { id }, data: { marketingConsent: false } });
  await recordNewsletterConsent(tx, {
    granted: false,
    source: linkSource,
    emailHmac: emailHmac(email),
    userId: id,
  });
}

async function dropGuest(tx: Tx, pseudonym: string): Promise<boolean> {
  const { count } = await removeGuest(tx, pseudonym);
  if (count === 0) return false;
  await recordNewsletterConsent(tx, { granted: false, source: linkSource, emailHmac: pseudonym });
  return true;
}

// Whose link to send to an address, or null when it is not on the list. One that still waits for the
// confirmation counts too: its owner wants no more e-mails either.
export async function findSubscriber(email: string): Promise<Subscriber | null> {
  const findAccount = async (): Promise<Subscriber | null> => {
    const account = await db.user.findFirst({
      where: { email: normalizeEmail(email), marketingConsent: true },
      select: { id: true },
    });
    return account && { kind: "account", userId: account.id };
  };
  const account = await findAccount();
  if (account) return account;
  const pseudonym = emailHmac(email);
  const guests = await db.newsletterSubscriber.count({ where: { emailHmac: pseudonym } });
  if (guests > 0) return { kind: "guest", emailHmac: pseudonym };
  // A sign-in may have moved the guest to the account between the two questions.
  return findAccount();
}
