"use server";

import * as changes from "@/lib/admin/product-changes";
import { runProductAction } from "@/lib/admin/run-product-action";
import type { ProductActionResult } from "@/lib/types/admin-products";
import {
  availabilitySchema,
  productSchema,
  salesPauseSchema,
  visibilitySchema,
} from "@/lib/validation/admin-products";

type Changed = ProductActionResult<{ changed: boolean }>;

export async function setProductVisibility(input: unknown): Changed {
  return runProductAction(
    "product-visibility",
    visibilitySchema,
    input,
    ({ productId, visible }, actor) => changes.setVisibility(productId, visible, actor),
  );
}

export async function setProductSalesPaused(input: unknown): Changed {
  return runProductAction(
    "product-sales-pause",
    salesPauseSchema,
    input,
    ({ productId, paused }, actor) => changes.setSalesPaused(productId, paused, actor),
  );
}

export async function setProductAvailability(input: unknown): Changed {
  return runProductAction(
    "product-availability",
    availabilitySchema,
    input,
    ({ productId, availability, leadTimeDays }, actor) =>
      changes.setAvailability(productId, availability, leadTimeDays, actor),
  );
}

export async function deleteProduct(input: unknown): Changed {
  return runProductAction("product-delete", productSchema, input, ({ productId }, actor) =>
    changes.deleteProduct(productId, actor),
  );
}

export async function restoreProduct(input: unknown): Changed {
  return runProductAction("product-restore", productSchema, input, ({ productId }, actor) =>
    changes.restoreProduct(productId, actor),
  );
}
