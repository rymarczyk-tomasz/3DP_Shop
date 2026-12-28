import { adminOrdersContent } from "@/content/pl/admin-orders";
import type { OrderStatus } from "@/generated/prisma/enums";
import {
  byteOrderMark,
  csvLineEnd,
  csvSeparator,
  csvText,
  orderCsvLine,
} from "@/lib/admin/order-csv-line";
import { db } from "@/lib/db";

const batchSize = 1000;

// Newest first, read in batches, so no single query returns the whole history.
export async function buildOrdersCsv(status?: OrderStatus): Promise<{ csv: string; rows: number }> {
  const lines = [Object.values(adminOrdersContent.export.columns).map(csvText).join(csvSeparator)];
  let before: number | undefined;
  for (;;) {
    const orders = await db.order.findMany({
      where: { status, ...(before === undefined ? {} : { number: { lt: before } }) },
      orderBy: { number: "desc" },
      take: batchSize,
      select: {
        number: true,
        createdAt: true,
        paidAt: true,
        status: true,
        paymentMethod: true,
        itemsGross: true,
        discountGross: true,
        discountCode: true,
        shippingGross: true,
        totalGross: true,
        customerName: true,
        email: true,
        anonymizedAt: true,
      },
    });
    lines.push(...orders.map(orderCsvLine));
    before = orders.at(-1)?.number;
    if (orders.length < batchSize) break;
  }
  return { csv: byteOrderMark + lines.join(csvLineEnd) + csvLineEnd, rows: lines.length - 1 };
}
