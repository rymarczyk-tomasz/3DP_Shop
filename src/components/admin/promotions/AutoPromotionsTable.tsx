"use client";

import { CardCell } from "@/components/admin/CardTable";
import { adminPromotionsContent } from "@/content/pl/admin-promotions";
import { PromotionKind } from "@/generated/prisma/enums";
import { deletePromotion, setPromotionActive } from "@/lib/admin/promotion-actions";
import { promotionEditPath } from "@/lib/admin/promotion-paths";
import type { AdminPromotionRow } from "@/lib/types/admin-promotions";
import { PromotionList } from "./PromotionList";

const { auto: content, discounts, scope } = adminPromotionsContent;

function descriptionOf({ kind, percent, parts, scope: covered }: AdminPromotionRow): string {
  if (percent === null) return content.unreadable;
  return kind === PromotionKind.BUNDLE
    ? `${content.bundle}: ${parts.map((part) => part || content.missingPart).join(" + ")}`
    : `${content.sale}: ${scope(covered)}`;
}

export function AutoPromotionsTable({ promotions }: { promotions: readonly AdminPromotionRow[] }) {
  return (
    <PromotionList
      caption={content.caption}
      columns={content.columns}
      rows={promotions}
      viewOf={(promotion) => ({
        name: promotion.name,
        description: descriptionOf(promotion),
        cells: (
          <CardCell className="font-semibold">
            {promotion.percent !== null && discounts.PERCENT(String(promotion.percent))}
          </CardCell>
        ),
        editHref: promotionEditPath(promotion.id),
      })}
      setActive={setPromotionActive}
      remove={deletePromotion}
    />
  );
}
