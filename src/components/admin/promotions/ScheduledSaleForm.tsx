"use client";

import { EditForm } from "@/components/admin/form/EditForm";
import { adminPaths } from "@/content/pl/admin";
import { promotionFormContent } from "@/content/pl/promotion-forms";
import type { ScopeChoices } from "@/lib/types/admin-promotions";
import {
  scheduledSaleFormSchema,
  type ScheduledSaleFormInput,
} from "@/lib/validation/promotion-forms";
import { NameSection } from "./NameSection";
import { ScopeSection } from "./ScopeSection";
import { usePromotionForm } from "./use-promotion-form";
import { ValiditySection } from "./ValiditySection";

const { sale: content, back } = promotionFormContent;

const emptySale: ScheduledSaleFormInput = {
  kind: "SCHEDULED_SALE",
  name: "",
  percent: "",
  days: { from: "", to: "" },
  scope: { kind: "selected", categoryIds: [], productIds: [] },
  active: true,
};

type ScheduledSaleFormProps = {
  promotion: { id: string; version: string; values: ScheduledSaleFormInput } | null;
  choices: ScopeChoices;
  justAdded?: boolean;
};

export function ScheduledSaleForm({ promotion, choices, justAdded }: ScheduledSaleFormProps) {
  const { form, save } = usePromotionForm({
    schema: scheduledSaleFormSchema,
    promotion,
    empty: emptySale,
    added: justAdded ? content.added : null,
  });
  return (
    <EditForm
      save={save}
      title={promotion ? content.editTitle : content.addTitle}
      back={{ href: adminPaths.promotions, label: back }}
      addLabel={content.add}
      main={
        <>
          <NameSection form={form} texts={content} />
          <ScopeSection form={form} choices={choices} />
        </>
      }
      side={<ValiditySection form={form} />}
    />
  );
}
