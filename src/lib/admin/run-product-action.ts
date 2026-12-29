import { refresh, updateTag } from "next/cache";
import type { z } from "zod";
import { runAdminAction } from "@/lib/admin/action";
import { catalogTag } from "@/lib/catalog/cached";
import type { AdminContext } from "@/lib/types/admin";
import { productActionRefusals, type ProductActionResult } from "@/lib/types/admin-products";

// runAdminAction() for one product. After a change the next page of the shop already shows it
// (updateTag waits for fresh data), and so does the panel. Without one only the panel is read
// again: a refusal usually means the page was out of date. Not a "use server" file itself: everything
// exported from one of those can be called from outside.
export function runProductAction<S extends z.ZodType, T extends { changed: boolean }>(
  name: string,
  schema: S,
  input: unknown,
  handler: (data: z.output<S>, context: AdminContext) => Promise<T>,
): ProductActionResult<T> {
  return runAdminAction(
    { name, schema, refusals: productActionRefusals },
    input,
    async (data, context) => {
      let changed = false;
      try {
        const result = await handler(data, context);
        changed = result.changed;
        return result;
      } finally {
        if (changed) updateTag(catalogTag);
        else refresh();
      }
    },
  );
}
