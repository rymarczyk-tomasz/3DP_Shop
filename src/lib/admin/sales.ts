import { Prisma } from "@/generated/prisma/client";
import { db, type DbClient } from "@/lib/db";
import type { CodeSales, DaySales, ProductSales, ReportPeriod } from "@/lib/types/admin-reports";
import { addDays, dayKeysBetween, warsawDayStart } from "@/lib/warsaw-day";

// What a sale is, for the dashboard and the reports alike (docs/ARCHITECTURE.md, "Raporty"):
// - an order counts once, for its whole total, on the Polish day its money arrived (paidAt),
//   whatever its status is now. An order that was never paid has no such day, and a paid one is
//   never cancelled; a late payment counts on the day it came;
// - a refund takes money off on the day it went out (settledAt), also when the order was paid in an
//   earlier period. A refund that is on its way or failed takes nothing;
// - a second payment for the same order is not a sale, so sending it back is not a refund here.
// Amounts come from the snapshot in the order, which stays after the customer's data is removed.
// The sums are made by the database.

// The columns hold UTC without a time zone, so nothing here may depend on the zone of the session.
const within = (column: Prisma.Sql, { from, to }: ReportPeriod) => Prisma.sql`
  ${column} >= ${warsawDayStart(from).toISOString()}::timestamptz AT TIME ZONE 'UTC'
  AND ${column} < ${warsawDayStart(addDays(to, 1)).toISOString()}::timestamptz AT TIME ZONE 'UTC'`;

const polishDay = (column: Prisma.Sql) =>
  Prisma.sql`to_char(${column} AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Warsaw', 'YYYY-MM-DD')`;

const paidAt = Prisma.sql`"order"."paidAt"`;
const settledAt = Prisma.sql`"refund"."settledAt"`;

// The discount of an order is its bundles and then its code, read by the rules of
// readOrderDiscounts(): a snapshot that cannot be read or does not fit the discount is ignored whole.
const readableBundle = Prisma.sql`"part" @? '$ ? (@.id.type() == "string"
  && @.name.type() == "string" && @.amountGross.type() == "number" && @.amountGross >= 0
  && @.amountGross % 1 == 0)'`;

const movements = (period: ReportPeriod) => Prisma.sql`
  WITH "sold" AS (
    SELECT "order"."id", "order"."number", ${polishDay(paidAt)} AS "day", "order"."discountCode",
      "order"."itemsGross", "order"."shippingGross", "order"."totalGross", "order"."discountGross",
      CASE
        WHEN "order"."discountCode" IS NULL THEN 0
        WHEN "bundle"."gross" <= "order"."discountGross"
          THEN "order"."discountGross" - "bundle"."gross"::int
        ELSE "order"."discountGross"
      END AS "codeDiscountGross"
    FROM "Order" "order"
    CROSS JOIN LATERAL (
      SELECT CASE WHEN bool_and(${readableBundle})
        THEN sum(("part" -> 'amountGross')::numeric) FILTER (WHERE ${readableBundle})
        ELSE 0 END AS "gross"
      FROM jsonb_array_elements(
        CASE jsonb_typeof("order"."promotionDiscounts")
          WHEN 'array' THEN "order"."promotionDiscounts" ELSE '[]'::jsonb
        END) "part"
    ) "bundle"
    WHERE ${within(paidAt, period)}
  ), "refunded" AS (
    SELECT "refund"."orderId", ${polishDay(settledAt)} AS "day", "refund"."amountGross",
      "refund"."shippingGross", "refund"."items"
    FROM "Refund" "refund"
    WHERE "refund"."status" = 'SUCCEEDED' AND NOT "refund"."overpayment"
      AND ${within(settledAt, period)}
  )`;

// Sums and counts come back as bigint, because they may outgrow a 32-bit integer.
type Raw<Row> = { [Key in keyof Row]: Row[Key] extends number ? bigint : Row[Key] };

function withNumbers<Row extends object>(row: Raw<Row>): Row {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => {
      if (typeof value !== "bigint") return [key, value];
      const number = Number(value);
      if (!Number.isSafeInteger(number)) throw new RangeError(`${key} is too large`);
      return [key, number];
    }),
  ) as Row;
}

const noSales = {
  orders: 0,
  itemsGross: 0,
  codeDiscountGross: 0,
  bundleDiscountGross: 0,
  shippingGross: 0,
  soldGross: 0,
  refundedItemsGross: 0,
  refundedShippingGross: 0,
};

// Every day of the period, oldest first, also the days without a sale.
export async function salesByDay(period: ReportPeriod, client: DbClient = db): Promise<DaySales[]> {
  const rows = await client.$queryRaw<Raw<DaySales>[]>`
    ${movements(period)}
    SELECT "day", sum("orders") AS "orders", sum("items") AS "itemsGross",
      sum("byCode") AS "codeDiscountGross", sum("byBundles") AS "bundleDiscountGross",
      sum("shipping") AS "shippingGross", sum("total") AS "soldGross",
      sum("itemsBack") AS "refundedItemsGross", sum("shippingBack") AS "refundedShippingGross"
    FROM (
      SELECT "day", 1 AS "orders", "itemsGross" AS "items", "codeDiscountGross" AS "byCode",
        "discountGross" - "codeDiscountGross" AS "byBundles", "shippingGross" AS "shipping",
        "totalGross" AS "total", 0 AS "itemsBack", 0 AS "shippingBack"
      FROM "sold"
      UNION ALL
      SELECT "day", 0, 0, 0, 0, 0, 0, "amountGross" - "shippingGross", "shippingGross"
      FROM "refunded"
    ) "movement"
    GROUP BY "day"`;
  const byDay = new Map(rows.map((row) => [row.day, withNumbers<DaySales>(row)]));
  return dayKeysBetween(period.from, period.to).map((day) => byDay.get(day) ?? { day, ...noSales });
}

// The products sold or refunded in the period, most pieces kept by customers first. By the product
// of the order, so a new name or SKU does not split it.
export async function salesByProduct(
  period: ReportPeriod,
  client: DbClient = db,
): Promise<ProductSales[]> {
  const rows = await client.$queryRaw<Raw<ProductSales>[]>`
    ${movements(period)}
    SELECT "key", (array_agg("name" ORDER BY "number" DESC, "id"))[1] AS "name",
      (array_agg("sku" ORDER BY "number" DESC, "id"))[1] AS "sku",
      sum("units") AS "soldUnits", sum("unitsBack") AS "refundedUnits",
      sum("gross") AS "soldGross", sum("grossBack") AS "refundedGross"
    FROM (
      SELECT COALESCE("item"."productId", "item"."sku") AS "key", "item"."id", "item"."name",
        "item"."sku", "sold"."number", "item"."quantity" AS "units",
        "item"."lineTotalGross" AS "gross", 0 AS "unitsBack", 0 AS "grossBack"
      FROM "sold" JOIN "OrderItem" "item" ON "item"."orderId" = "sold"."id"
      UNION ALL
      SELECT COALESCE("item"."productId", "item"."sku"), "item"."id", "item"."name", "item"."sku",
        "order"."number", 0, 0, "line"."quantity", "line"."amountGross"
      FROM "refunded"
      CROSS JOIN LATERAL jsonb_to_recordset("refunded"."items")
        AS "line" ("orderItemId" text, "quantity" int, "amountGross" int)
      JOIN "OrderItem" "item"
        ON "item"."id" = "line"."orderItemId" AND "item"."orderId" = "refunded"."orderId"
      JOIN "Order" "order" ON "order"."id" = "refunded"."orderId"
    ) "movement"
    GROUP BY "key"
    ORDER BY sum("units") - sum("unitsBack") DESC, sum("gross") - sum("grossBack") DESC, "key"`;
  return rows.map((row) => withNumbers<ProductSales>(row));
}

// The codes of the orders paid or refunded in the period, most orders first, and the orders without
// a code last. The code is the one saved in the order; a cancelled order was never paid, so a use
// that was given back is not here.
export async function salesByCode(
  period: ReportPeriod,
  client: DbClient = db,
): Promise<CodeSales[]> {
  const rows = await client.$queryRaw<Raw<CodeSales>[]>`
    ${movements(period)}
    SELECT "used".*, COALESCE("known"."type" = 'FREE_SHIPPING', false) AS "freeShipping"
    FROM (
      SELECT "code", sum("orders") AS "orders", sum("discount") AS "discountGross",
        sum("total") AS "soldGross", sum("back") AS "refundedGross"
      FROM (
        SELECT "discountCode" AS "code", 1 AS "orders", "codeDiscountGross" AS "discount",
          "totalGross" AS "total", 0 AS "back"
        FROM "sold"
        UNION ALL
        SELECT "order"."discountCode", 0, 0, 0, "refunded"."amountGross"
        FROM "refunded" JOIN "Order" "order" ON "order"."id" = "refunded"."orderId"
      ) "movement"
      GROUP BY "code"
    ) "used"
    LEFT JOIN "DiscountCode" "known" ON "known"."code" = "used"."code"
    ORDER BY "used"."code" IS NULL, "used"."orders" DESC,
      "used"."soldGross" - "used"."refundedGross" DESC, "used"."code"`;
  return rows.map((row) => withNumbers<CodeSales>(row));
}

export type SalesReports = { days: DaySales[]; products: ProductSales[]; codes: CodeSales[] };

// The three reports from one state of the database, so an order paid in this very moment is in all
// of them or in none.
export function getSalesReports(period: ReportPeriod): Promise<SalesReports> {
  return db.$transaction(
    async (tx) => ({
      days: await salesByDay(period, tx),
      products: await salesByProduct(period, tx),
      codes: await salesByCode(period, tx),
    }),
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
}
