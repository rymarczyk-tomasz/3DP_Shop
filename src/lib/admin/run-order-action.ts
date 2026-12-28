import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminPaths } from "@/content/pl/admin";
import { AdminActionError, runAdminAction } from "@/lib/admin/action";
import type { RateLimitRule } from "@/lib/rate-limit";
import type { AdminActionResult, AdminContext } from "@/lib/types/admin";
import { orderActionRefusals, type OrderActionRefusal } from "@/lib/types/admin-orders";

// Shared by the actions on orders, refunds and return requests. Not a "use server" file itself:
// everything exported from one of those can be called from outside.

export type OrderActionResult<T = null> = Promise<AdminActionResult<T, OrderActionRefusal>>;

export const orderSchema = z.object({ orderId: z.string().min(1).max(64) });

export function refuse(code: OrderActionRefusal): never {
  throw new AdminActionError(code);
}

export const auditOf = ({ actorId, ip }: AdminContext) => ({ actorId, ip });

// What the domain functions need to know about the admin.
export const changeOf = (context: AdminContext) => ({
  actorLabel: context.actorLabel,
  audit: auditOf(context),
});

// runAdminAction() for one order. Whatever the outcome, the whole panel is read again: the order,
// the lists and the counters in the menu. A refusal usually means the page was out of date.
export function runOrderAction<S extends z.ZodType, T>(
  name: string,
  schema: S,
  input: unknown,
  handler: (data: z.output<S>, context: AdminContext) => Promise<T>,
  limit?: { key: string; rule: RateLimitRule },
): OrderActionResult<T> {
  return runAdminAction(
    { name, schema, refusals: orderActionRefusals, limit },
    input,
    async (data, context) => {
      try {
        return await handler(data, context);
      } finally {
        revalidatePath(adminPaths.dashboard, "layout");
      }
    },
  );
}
