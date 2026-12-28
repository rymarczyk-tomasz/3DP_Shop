import { updateTag } from "next/cache";
import type { z } from "zod";
import { runAdminAction } from "@/lib/admin/action";
import { catalogTag } from "@/lib/catalog/cached";
import type { AdminContext } from "@/lib/types/admin";
import { productActionRefusals, type ProductActionResult } from "@/lib/types/admin-products";

// runAdminAction() for one product. Whatever the outcome, the shop and the panel are read again:
// the next page of the shop already shows the change (updateTag waits for fresh data), and a
// refusal usually means the list was out of date. Not a "use server" file itself: everything
// exported from one of those can be called from outside.
export function runProductAction<S extends z.ZodType, T>(
  name: string,
  schema: S,
  input: unknown,
  handler: (data: z.output<S>, context: AdminContext) => Promise<T>,
): ProductActionResult<T> {
  return runAdminAction(
    { name, schema, refusals: productActionRefusals },
    input,
    async (data, context) => {
      try {
        return await handler(data, context);
      } finally {
        updateTag(catalogTag);
      }
    },
  );
}
