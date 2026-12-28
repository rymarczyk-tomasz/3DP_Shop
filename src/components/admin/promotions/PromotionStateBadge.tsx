import { Badge } from "@/components/ui/Badge";
import { adminPromotionsContent } from "@/content/pl/admin-promotions";
import type { PromotionState } from "@/lib/pricing/promotion-state";

const tones = {
  active: "success",
  planned: "info",
  ended: "neutral",
  used_up: "danger",
  off: "neutral",
} as const satisfies Record<PromotionState, string>;

export function PromotionStateBadge({ state }: { state: PromotionState }) {
  return <Badge tone={tones[state]}>{adminPromotionsContent.states[state]}</Badge>;
}
