import type { Prisma } from "@/generated/prisma/client";

// Every change of an order starts with this lock; false when there is no such order.
export async function lockOrder(tx: Prisma.TransactionClient, orderId: string): Promise<boolean> {
  const orders = await tx.$queryRaw<unknown[]>`
    SELECT 1 FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
  return orders.length > 0;
}
