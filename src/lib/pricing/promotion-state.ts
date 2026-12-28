import type { DateRange } from "@/lib/pricing/day-range";

export type PromotionState = "active" | "planned" | "ended" | "used_up" | "off";

type Stateful = DateRange & { active: boolean; maxUses?: number | null; usedCount?: number };

// What a code or a promotion does right now, the same way evaluateDiscountCode() and the price
// timeline see it.
export function promotionStateOf(
  { active, startsAt, endsAt, maxUses = null, usedCount = 0 }: Stateful,
  now: Date,
): PromotionState {
  if (!active) return "off";
  if (endsAt !== null && endsAt <= now) return "ended";
  if (maxUses !== null && usedCount >= maxUses) return "used_up";
  if (startsAt !== null && startsAt > now) return "planned";
  return "active";
}
