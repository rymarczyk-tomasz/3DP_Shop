"use client";

import { CardCell } from "@/components/admin/CardTable";
import { adminPromotionsContent, promotionActionErrors } from "@/content/pl/admin-promotions";
import { DiscountType } from "@/generated/prisma/enums";
import { deleteDiscountCode, setDiscountCodeActive } from "@/lib/admin/promotion-actions";
import { discountCodeEditPath } from "@/lib/admin/promotion-paths";
import { formatPLN } from "@/lib/money";
import type { AdminDiscountCodeRow } from "@/lib/types/admin-promotions";
import { PromotionList } from "./PromotionList";

const { codes: content, discounts, scope } = adminPromotionsContent;

// The conditions of the code in one line.
const conditionsOf = (code: AdminDiscountCodeRow) =>
  [
    scope(code.scope),
    ...(code.minCartGross === null ? [] : [content.minimum(formatPLN(code.minCartGross))]),
    ...(code.firstOrderOnly ? [content.firstOrder] : []),
    ...(code.maxUsesPerCustomer === null ? [] : [content.perCustomer(code.maxUsesPerCustomer)]),
  ].join(" · ");

export function DiscountCodesTable({ codes }: { codes: readonly AdminDiscountCodeRow[] }) {
  return (
    <PromotionList
      caption={content.caption}
      columns={content.columns}
      rows={codes}
      viewOf={(code) => ({
        name: code.code,
        description: conditionsOf(code),
        cells: (
          <>
            <CardCell className="font-semibold">
              {discounts[code.type](
                code.type === DiscountType.AMOUNT ? formatPLN(code.value) : String(code.value),
              )}
            </CardCell>
            <CardCell>{content.uses(code.usedCount, code.maxUses)}</CardCell>
          </>
        ),
        editHref: discountCodeEditPath(code.id),
        keepReason: code.everUsed ? promotionActionErrors.promotion_used : undefined,
      })}
      setActive={setDiscountCodeActive}
      remove={deleteDiscountCode}
    />
  );
}
