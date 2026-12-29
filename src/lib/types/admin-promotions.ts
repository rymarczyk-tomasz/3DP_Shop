import type { DiscountType, PromotionKind } from "@/generated/prisma/enums";
import type { PromotionState } from "@/lib/pricing/promotion-state";
import type { AdminActionResult } from "@/lib/types/admin";
import type { DiscountCodeFormInput, PromotionFormInput } from "@/lib/validation/promotion-forms";

// How much of the shop a discount covers. Null: all of it.
export type ScopeSummary = { categories: number; products: number } | null;

export type PromotionRow = {
  id: string;
  // The state on the screen; see checkVersion().
  version: string;
  // Polish calendar days, both included; empty without a limit.
  days: { from: string; to: string };
  active: boolean;
  state: PromotionState;
};

export type AdminDiscountCodeRow = PromotionRow & {
  code: string;
  type: DiscountType;
  value: number;
  minCartGross: number | null;
  firstOrderOnly: boolean;
  maxUsesPerCustomer: number | null;
  scope: ScopeSummary;
  usedCount: number;
  maxUses: number | null;
  // Used at least once, cancelled orders included, so it stays in the history.
  everUsed: boolean;
};

export type AdminPromotionRow = PromotionRow & {
  name: string;
  kind: PromotionKind;
  // Null when the stored settings cannot be read; the promotion then does nothing.
  percent: number | null;
  scope: ScopeSummary;
  // The names of what a bundle is made of.
  parts: string[];
};

export type AdminDiscountCodeFormData = {
  id: string;
  version: string;
  everUsed: boolean;
  values: DiscountCodeFormInput;
};

export type AdminPromotionFormData = { id: string; version: string; values: PromotionFormInput };

// What a discount can cover, for the forms.
export type ScopeChoice = { id: string; name: string; deleted?: boolean };
export type ScopeChoices = { categories: ScopeChoice[]; products: ScopeChoice[] };

export const promotionActionRefusals = [
  "not_found",
  "promotion_changed",
  "list_outdated",
  "code_taken",
  // A used code keeps its name and value, and is switched off instead of deleted.
  "code_used",
  "promotion_used",
  "scope_missing",
] as const;
export type PromotionActionRefusal = (typeof promotionActionRefusals)[number];

export type PromotionActionResult<T = null> = Promise<AdminActionResult<T, PromotionActionRefusal>>;
