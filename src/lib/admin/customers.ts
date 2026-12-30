import { Prisma } from "@/generated/prisma/client";
import { Role } from "@/generated/prisma/enums";
import {
  consentsOf,
  guestOrdersOf,
  recordsOfAccount,
  recordsOfGuest,
  type CustomerRecords,
} from "@/lib/account/customer-records";
import { findDeletionBlocker, findGuestDeletionBlocker } from "@/lib/account/delete-account";
import { adminInquiryRows } from "@/lib/admin/inquiries";
import { adminOrderRows } from "@/lib/admin/orders";
import { matchesEveryTerm, splitSearchTerms } from "@/lib/catalog/search";
import { normalizeEmail } from "@/lib/crypto";
import { db, type DbClient } from "@/lib/db";
import type {
  AdminCustomerDetails,
  AdminCustomerList,
  AdminCustomerRow,
  AdminCustomerSearchResult,
  CustomerListView,
  CustomerRef,
} from "@/lib/types/admin-customers";
import type { NewsletterState } from "@/lib/types/newsletter";

// Customers with an account and guests, known only from their orders. Guest orders under the
// confirmed address of an account count as the account's, the way recordsOfAccount() has it. Admin
// accounts are not customers: they are neither listed nor opened here.

export const adminCustomersPageSize = 25;
export const customerSearchLimit = 50;

// Better Auth keeps the address of an account in lower case, and so does createOrder().
const customers = Prisma.sql`
  WITH "placed" AS (
    SELECT "order"."number", "order"."createdAt", "order"."customerName", "order"."email",
      "order"."emailHmac", COALESCE("order"."userId", "owner"."id") AS "ownerId"
    FROM "Order" "order"
    LEFT JOIN "user" "owner" ON "order"."userId" IS NULL AND "owner"."emailVerified"
      AND "owner"."role" = 'CUSTOMER' AND "owner"."email" = lower("order"."email")
    WHERE "order"."anonymizedAt" IS NULL
  ), "customer" AS (
    SELECT "user"."id", NULL::int AS "orderNumber", "user"."name", "user"."email",
      "user"."emailVerified" AS "confirmed", "user"."verificationEmailFailedAt" IS NOT NULL AS "linkFailed",
      "user"."createdAt" AS "since", COALESCE("own"."orders", 0) AS "orders",
      "own"."lastOrderAt", GREATEST("user"."createdAt", "own"."lastOrderAt") AS "activeAt"
    FROM "user"
    LEFT JOIN (
      SELECT "ownerId", count(*)::int AS "orders", max("createdAt") AS "lastOrderAt"
      FROM "placed" GROUP BY "ownerId"
    ) "own" ON "own"."ownerId" = "user"."id"
    WHERE "user"."role" = 'CUSTOMER'
    UNION ALL
    SELECT NULL, max("number"), (array_agg("customerName" ORDER BY "number" DESC))[1],
      (array_agg("email" ORDER BY "number" DESC))[1], true, false, min("createdAt"), count(*)::int, max("createdAt"),
      max("createdAt")
    FROM "placed" WHERE "ownerId" IS NULL GROUP BY "emailHmac"
  )`;

type CustomerRow = Omit<AdminCustomerRow, "ref"> & {
  id: string | null;
  orderNumber: number | null;
};

const rowColumns = Prisma.sql`"id", "orderNumber", "name", "email", "confirmed", "linkFailed",
  "since", "orders", "lastOrderAt"`;

// Who did something last comes first. The rest breaks a tie, so no page skips a row.
const latestFirst = Prisma.sql`"activeAt" DESC, "id", "orderNumber"`;

function toRow({ id, orderNumber, ...row }: CustomerRow): AdminCustomerRow {
  if (id !== null) return { ...row, ref: { kind: "account", id } };
  if (orderNumber === null) throw new Error("A guest without an order");
  return { ...row, ref: { kind: "guest", orderNumber } };
}

// One page of the list. A page past the end shows the last one.
export async function listAdminCustomers({
  page,
  unconfirmed,
}: CustomerListView): Promise<AdminCustomerList> {
  const [counted = { total: 0, unconfirmed: 0 }] = await db.$queryRaw<
    { total: number; unconfirmed: number }[]
  >`
    ${customers} SELECT count(*)::int AS "total",
      (count(*) FILTER (WHERE NOT "confirmed"))::int AS "unconfirmed" FROM "customer"`;
  const listed = unconfirmed ? counted.unconfirmed : counted.total;
  const totalPages = Math.max(Math.ceil(listed / adminCustomersPageSize), 1);
  const current = Math.min(page, totalPages);
  const rows = await db.$queryRaw<CustomerRow[]>`
    ${customers} SELECT ${rowColumns} FROM "customer"
    WHERE ${!unconfirmed} OR NOT "confirmed" ORDER BY ${latestFirst}
    LIMIT ${adminCustomersPageSize} OFFSET ${(current - 1) * adminCustomersPageSize}`;
  return {
    customers: rows.map(toRow),
    page: current,
    unconfirmed,
    totalPages,
    unconfirmedCount: counted.unconfirmed,
  };
}

// Every word in the name or the e-mail, whatever the case and the Polish accents.
export async function searchAdminCustomers(phrase: string): Promise<AdminCustomerSearchResult> {
  const terms = splitSearchTerms(phrase);
  if (terms.length === 0) return { rows: [], hasMore: false };
  const rows = await db.$queryRaw<CustomerRow[]>`
    ${customers} SELECT ${rowColumns} FROM "customer"
    WHERE ${matchesEveryTerm([Prisma.sql`"name"`, Prisma.sql`"email"`], terms)}
    ORDER BY ${latestFirst}
    LIMIT ${customerSearchLimit + 1}`;
  return {
    rows: rows.slice(0, customerSearchLimit).map(toRow),
    // One extra row tells whether there is more.
    hasMore: rows.length > customerSearchLimit,
  };
}

const accountSelect = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  verificationEmailFailedAt: true,
  phone: true,
  createdAt: true,
  marketingConsent: true,
} satisfies Prisma.UserSelect;

type FoundCustomer =
  | {
      kind: "account";
      user: Prisma.UserGetPayload<{ select: typeof accountSelect }>;
      records: CustomerRecords;
    }
  | { kind: "guest"; pseudonym: string; orderNumber: number; records: CustomerRecords };

// Who the reference stands for now, or null. The order of a guest who has an account since then
// leads to the account.
export async function findCustomer(
  ref: CustomerRef,
  client: DbClient = db,
): Promise<FoundCustomer | null> {
  const account = async (where: Prisma.UserWhereInput) => {
    const user = await client.user.findFirst({
      where: { ...where, role: Role.CUSTOMER },
      select: accountSelect,
    });
    return user && ({ kind: "account", user, records: recordsOfAccount(user) } as const);
  };
  if (ref.kind === "account") return account({ id: ref.id });

  const order = await client.order.findUnique({
    where: { number: ref.orderNumber },
    select: { userId: true, email: true, emailHmac: true, anonymizedAt: true },
  });
  if (!order || order.anonymizedAt) return null;
  if (order.userId) return account({ id: order.userId });
  const { emailHmac: pseudonym } = order;
  return (
    (await account({ email: normalizeEmail(order.email), emailVerified: true })) ?? {
      kind: "guest",
      pseudonym,
      orderNumber: ref.orderNumber,
      records: recordsOfGuest(pseudonym),
    }
  );
}

// Everything the panel shows about one customer. The caller has already checked the admin.
export async function getAdminCustomer(ref: CustomerRef): Promise<AdminCustomerDetails | null> {
  const customer = await findCustomer(ref);
  if (!customer) return null;
  const { records } = customer;
  const [orders, inquiries, consents, asGuest] = await Promise.all([
    adminOrderRows(records.orders),
    adminInquiryRows(records.inquiries),
    db.consent.findMany({
      where: await consentsOf(db, records),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        type: true,
        granted: true,
        documentVersion: true,
        source: true,
        createdAt: true,
      },
    }),
    db.newsletterSubscriber.findFirst({
      where: records.newsletter,
      select: { confirmedAt: true },
    }),
  ]);
  const guestNewsletter: NewsletterState = !asGuest
    ? "none"
    : asGuest.confirmedAt
      ? "subscribed"
      : "unconfirmed";

  if (customer.kind === "account") {
    const { id, name, email, emailVerified, phone, createdAt, marketingConsent } = customer.user;
    const blocker = await findDeletionBlocker(db, id);
    return {
      ref: { kind: "account", id },
      name,
      email,
      phone,
      confirmed: emailVerified,
      linkFailed: customer.user.verificationEmailFailedAt !== null,
      since: createdAt,
      orders,
      inquiries,
      consents,
      newsletter: marketingConsent ? "subscribed" : guestNewsletter,
      deletionBlocker: blocker === "admin" ? null : blocker,
    };
  }

  const newest = await db.order.findFirst({
    where: guestOrdersOf(customer.pseudonym),
    orderBy: { number: "desc" },
    select: { customerName: true, email: true, phone: true },
  });
  const first = orders.at(-1);
  if (!newest || !first) return null;
  return {
    ref: { kind: "guest", orderNumber: customer.orderNumber },
    name: newest.customerName,
    email: newest.email,
    phone: newest.phone,
    confirmed: true,
    linkFailed: false,
    since: first.createdAt,
    orders,
    inquiries,
    consents,
    newsletter: guestNewsletter,
    deletionBlocker: await findGuestDeletionBlocker(db, customer.pseudonym),
  };
}
