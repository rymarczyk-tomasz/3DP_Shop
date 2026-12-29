"use server";

import * as codes from "@/lib/admin/discount-code-save";
import * as promotions from "@/lib/admin/promotion-save";
import { catalogActionRunner } from "@/lib/admin/run-catalog-action";
import { promotionActionRefusals, type PromotionActionResult } from "@/lib/types/admin-promotions";
import {
  createDiscountCodeSchema,
  createPromotionSchema,
  deletePromotionSchema,
  switchPromotionSchema,
  updateDiscountCodeSchema,
  updatePromotionSchema,
} from "@/lib/validation/promotion-forms";

const runPromotionAction = catalogActionRunner(promotionActionRefusals);

type Created = PromotionActionResult<{ id: string }>;
type Saved = PromotionActionResult<{ version: string }>;
type Changed = PromotionActionResult<{ changed: boolean }>;

export async function createDiscountCode(input: unknown): Created {
  return runPromotionAction(
    "discount-code-create",
    createDiscountCodeSchema,
    input,
    ({ discountCode }, actor) => codes.createDiscountCode(discountCode, actor),
  );
}

export async function updateDiscountCode(input: unknown): Saved {
  return runPromotionAction(
    "discount-code-update",
    updateDiscountCodeSchema,
    input,
    ({ id, version, discountCode }, actor) =>
      codes.updateDiscountCode(id, version, discountCode, actor),
  );
}

export async function setDiscountCodeActive(input: unknown): Changed {
  return runPromotionAction(
    "discount-code-switch",
    switchPromotionSchema,
    input,
    ({ id, version, active }, actor) => codes.setDiscountCodeActive(id, version, active, actor),
  );
}

export async function deleteDiscountCode(input: unknown): Changed {
  return runPromotionAction(
    "discount-code-delete",
    deletePromotionSchema,
    input,
    ({ id, version }, actor) => codes.deleteDiscountCode(id, version, actor),
  );
}

export async function createPromotion(input: unknown): Created {
  return runPromotionAction(
    "promotion-create",
    createPromotionSchema,
    input,
    ({ promotion }, actor) => promotions.createPromotion(promotion, actor),
  );
}

export async function updatePromotion(input: unknown): Saved {
  return runPromotionAction(
    "promotion-update",
    updatePromotionSchema,
    input,
    ({ id, version, promotion }, actor) =>
      promotions.updatePromotion(id, version, promotion, actor),
  );
}

export async function setPromotionActive(input: unknown): Changed {
  return runPromotionAction(
    "promotion-switch",
    switchPromotionSchema,
    input,
    ({ id, version, active }, actor) => promotions.setPromotionActive(id, version, active, actor),
  );
}

export async function deletePromotion(input: unknown): Changed {
  return runPromotionAction(
    "promotion-delete",
    deletePromotionSchema,
    input,
    ({ id, version }, actor) => promotions.deletePromotion(id, version, actor),
  );
}
