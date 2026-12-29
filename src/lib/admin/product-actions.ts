"use server";

import * as changes from "@/lib/admin/product-changes";
import { duplicateProduct as copyProduct } from "@/lib/admin/product-copy";
import * as saves from "@/lib/admin/product-save";
import { catalogActionRunner } from "@/lib/admin/run-catalog-action";
import { productActionRefusals, type ProductActionResult } from "@/lib/types/admin-products";
import {
  availabilitySchema,
  productSchema,
  salesPauseSchema,
  visibilitySchema,
} from "@/lib/validation/admin-products";
import { createProductSchema, updateProductSchema } from "@/lib/validation/product-form";

const runProductAction = catalogActionRunner(productActionRefusals);

type Changed = ProductActionResult<{ changed: boolean }>;

export async function createProduct(input: unknown): ProductActionResult<{ productId: string }> {
  return runProductAction("product-create", createProductSchema, input, ({ product }, actor) =>
    saves.createProduct(product, actor),
  );
}

export async function updateProduct(
  input: unknown,
): ProductActionResult<{ version: string; slug: string }> {
  return runProductAction(
    "product-update",
    updateProductSchema,
    input,
    ({ productId, version, product }, actor) =>
      saves.updateProduct(productId, version, product, actor),
  );
}

export async function duplicateProduct(input: unknown): ProductActionResult<{ productId: string }> {
  return runProductAction("product-duplicate", productSchema, input, ({ productId }, actor) =>
    copyProduct(productId, actor),
  );
}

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
