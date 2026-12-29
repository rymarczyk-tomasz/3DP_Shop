import { OrderStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { shortCustomerName } from "@/lib/admin/dashboard-stats";
import { parseOrderNumber } from "@/lib/admin/order-paths";
import { escapeLikePattern } from "@/lib/catalog/search";
import { db } from "@/lib/db";
import { parcelProblemOf, parcelProblemSelect } from "@/lib/shipping/parcel-problem";
import type {
  AdminOrderList,
  AdminOrderRow,
  AdminOrderSearchResult,
} from "@/lib/types/admin-orders";

export const adminOrdersPageSize = 25;
export const orderSearchLimit = 50;

const rowSelect = {
  number: true,
  customerName: true,
  createdAt: true,
  totalGross: true,
  status: true,
  shipment: { select: parcelProblemSelect },
} satisfies Prisma.OrderSelect;

// The number breaks a tie of two orders placed in the same millisecond, so no page skips a row.
const newestFirst = [
  { createdAt: "desc" },
  { number: "desc" },
] satisfies Prisma.OrderOrderByWithRelationInput[];

type OrderRow = Prisma.OrderGetPayload<{ select: typeof rowSelect }>;

function toRows(orders: readonly OrderRow[], now = new Date()): AdminOrderRow[] {
  return orders.map(({ shipment, customerName, ...order }) => ({
    ...order,
    customerName: shortCustomerName(customerName),
    parcelProblem: parcelProblemOf({ status: order.status, shipment }, now),
  }));
}

// Every order of one customer.
export async function adminOrderRows(where: Prisma.OrderWhereInput): Promise<AdminOrderRow[]> {
  const orders = await db.order.findMany({ where, orderBy: newestFirst, select: rowSelect });
  return toRows(orders);
}

// One page of the list with the counters of every tab. A page past the end shows the last one.
export async function listAdminOrders({
  status,
  page,
}: {
  status?: OrderStatus;
  page: number;
}): Promise<AdminOrderList> {
  const groups = await db.order.groupBy({ by: ["status"], _count: { _all: true } });
  const counts = Object.fromEntries(
    Object.values(OrderStatus).map((value) => [
      value,
      groups.find((group) => group.status === value)?._count._all ?? 0,
    ]),
  ) as Record<OrderStatus, number>;
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);

  const matching = status ? counts[status] : total;
  const totalPages = Math.max(Math.ceil(matching / adminOrdersPageSize), 1);
  const current = Math.min(page, totalPages);
  const orders = await db.order.findMany({
    where: { status },
    orderBy: newestFirst,
    skip: (current - 1) * adminOrdersPageSize,
    take: adminOrdersPageSize,
    select: rowSelect,
  });
  return { orders: toRows(orders), page: current, totalPages, counts, total };
}

// By number ("1052" or "#1052"), by a part of the customer's name or of the e-mail.
export async function searchAdminOrders(phrase: string): Promise<AdminOrderSearchResult> {
  const number = parseOrderNumber(phrase.replace(/^#/, ""));
  // LIKE wildcards typed by the admin are plain characters.
  const contains = escapeLikePattern(phrase);
  const orders = await db.order.findMany({
    where: {
      OR: [
        ...(number === null ? [] : [{ number }]),
        { customerName: { contains, mode: "insensitive" } },
        // Orders without customer data hold a placeholder address, not a real one.
        { email: { contains, mode: "insensitive" }, anonymizedAt: null },
      ],
    },
    orderBy: newestFirst,
    // One extra row tells whether there is more.
    take: orderSearchLimit + 1,
    select: rowSelect,
  });
  return {
    rows: toRows(orders.slice(0, orderSearchLimit)),
    hasMore: orders.length > orderSearchLimit,
  };
}
