import { Prisma } from "@/generated/prisma/client";
import { consentSourceLabel } from "@/content/pl/admin-customers";
import { adminNewsletterContent } from "@/content/pl/admin-newsletter";
import { matchesEveryTerm, splitSearchTerms } from "@/lib/catalog/search";
import { csvFile, csvLine, csvText } from "@/lib/csv";
import { db } from "@/lib/db";
import { unsubscribeUrl } from "@/lib/newsletter/links";
import type {
  AdminSubscriber,
  AdminSubscriberList,
  AdminSubscriberSearchResult,
} from "@/lib/types/admin-newsletter";
import { warsawDayKey } from "@/lib/warsaw-day";

// Who gets the newsletter now, by the rules of src/lib/newsletter/subscription.ts: accounts with a
// confirmed address and the switch on, and guests who confirmed theirs. An address that is both is
// listed once, as the account. Consent only tells when and where the consent of an account came
// from: its rows are the history and never decide who is on the list.

export const subscribersPageSize = 50;
export const subscriberSearchLimit = 50;

const subscribers = Prisma.sql`
  WITH "account" AS (
    SELECT "id", "email" FROM "user" WHERE "marketingConsent" AND "emailVerified"
  ), "subscriber" AS (
    SELECT "account"."id" AS "userId", NULL::text AS "emailHmac", "account"."email",
      "given"."createdAt" AS "consentAt", "given"."source"
    FROM "account"
    LEFT JOIN LATERAL (
      SELECT "createdAt", "source" FROM "Consent"
      WHERE "userId" = "account"."id" AND "type" = 'NEWSLETTER' AND "granted"
      ORDER BY "createdAt" DESC, "id" DESC LIMIT 1
    ) "given" ON true
    UNION ALL
    SELECT NULL, "guest"."emailHmac", "guest"."email", "guest"."confirmedAt",
      'newsletter-confirmation'
    FROM "NewsletterSubscriber" "guest"
    WHERE "guest"."confirmedAt" IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM "account" WHERE lower("account"."email") = lower("guest"."email"))
  )`;

const listColumns = Prisma.sql`"email", "consentAt", "source"`;

// An address is on the list once, so it breaks every tie.
const newestFirst = Prisma.sql`"consentAt" DESC NULLS LAST, "email"`;

// One page of the list. A page past the end shows the last one.
export async function listSubscribers(page: number): Promise<AdminSubscriberList> {
  const [counted] = await db.$queryRaw<{ total: number }[]>`
    ${subscribers} SELECT count(*)::int AS "total" FROM "subscriber"`;
  const total = counted?.total ?? 0;
  const totalPages = Math.max(Math.ceil(total / subscribersPageSize), 1);
  const current = Math.min(page, totalPages);
  const rows = await db.$queryRaw<AdminSubscriber[]>`
    ${subscribers} SELECT ${listColumns} FROM "subscriber" ORDER BY ${newestFirst}
    LIMIT ${subscribersPageSize} OFFSET ${(current - 1) * subscribersPageSize}`;
  return { subscribers: rows, total, page: current, totalPages };
}

export async function findSubscribers(phrase: string): Promise<AdminSubscriberSearchResult> {
  const terms = splitSearchTerms(phrase);
  if (terms.length === 0) return { rows: [], hasMore: false };
  const rows = await db.$queryRaw<AdminSubscriber[]>`
    ${subscribers} SELECT ${listColumns} FROM "subscriber"
    WHERE ${matchesEveryTerm([Prisma.sql`"email"`], terms)}
    ORDER BY ${newestFirst}
    LIMIT ${subscriberSearchLimit + 1}`;
  return {
    rows: rows.slice(0, subscriberSearchLimit),
    // One extra row tells whether there is more.
    hasMore: rows.length > subscriberSearchLimit,
  };
}

type SubscriberRow = AdminSubscriber & { userId: string | null; emailHmac: string | null };

// Every row with a working link to leave the list. One query, so the file is the list of one moment.
export async function buildNewsletterCsv(): Promise<{ csv: string; rows: number }> {
  const rows = await db.$queryRaw<SubscriberRow[]>`
    ${subscribers} SELECT "userId", "emailHmac", ${listColumns} FROM "subscriber"
    ORDER BY ${newestFirst}`;
  const lines = rows.map(({ email, consentAt, source, userId, emailHmac }) =>
    csvLine([
      csvText(email),
      consentAt ? warsawDayKey(consentAt) : "",
      csvText(source ? consentSourceLabel(source) : ""),
      unsubscribeUrl(
        userId !== null
          ? { kind: "account", userId }
          : { kind: "guest", emailHmac: emailHmac ?? "" },
      ),
    ]),
  );
  return {
    csv: csvFile(Object.values(adminNewsletterContent.export.columns), lines),
    rows: lines.length,
  };
}
