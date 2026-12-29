"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { ChangeEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { EditForm } from "@/components/admin/form/EditForm";
import { useSaveForm } from "@/components/admin/form/use-save-form";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { RadioCard } from "@/components/ui/RadioCard";
import { SectionCard } from "@/components/ui/SectionCard";
import { adminPaths } from "@/content/pl/admin";
import { promotionActionErrors } from "@/content/pl/admin-promotions";
import { promotionFormContent } from "@/content/pl/promotion-forms";
import { DiscountType } from "@/generated/prisma/enums";
import { createDiscountCode, updateDiscountCode } from "@/lib/admin/promotion-actions";
import { discountCodeEditPath } from "@/lib/admin/promotion-paths";
import { fieldProps } from "@/lib/form-field";
import type { AdminDiscountCodeFormData, ScopeChoices } from "@/lib/types/admin-promotions";
import {
  discountCodeFormSchema,
  type DiscountCodeFormData,
  type DiscountCodeFormInput,
} from "@/lib/validation/promotion-forms";
import { ScopeSection } from "./ScopeSection";
import { ValiditySection } from "./ValiditySection";

const { code: content, scope, back } = promotionFormContent;

const emptyCode: DiscountCodeFormInput = {
  code: "",
  discount: { type: DiscountType.PERCENT, value: "" },
  minCart: "",
  maxUses: "",
  maxUsesPerCustomer: "",
  firstOrderOnly: false,
  days: { from: "", to: "" },
  scope: { kind: "all", categoryIds: [], productIds: [] },
  active: true,
};

type DiscountCodeFormProps = {
  // Null adds a new one.
  discountCode: AdminDiscountCodeFormData | null;
  choices: ScopeChoices;
  // The page was opened right after the code was added.
  justAdded?: boolean;
};

export function DiscountCodeForm({
  discountCode,
  choices,
  justAdded = false,
}: DiscountCodeFormProps) {
  const form = useForm<DiscountCodeFormInput, unknown, DiscountCodeFormData>({
    resolver: zodResolver(discountCodeFormSchema),
    mode: "onTouched",
    defaultValues: discountCode?.values ?? emptyCode,
  });
  const save = useSaveForm({
    form,
    version: discountCode?.version ?? null,
    added: justAdded ? content.added : null,
    errors: promotionActionErrors,
    fieldOf: { code_taken: "code" },
    staleRefusal: "promotion_changed",
    create: async (values) => {
      const result = await createDiscountCode({ discountCode: values });
      if (!result.ok) return result;
      return { ok: true, data: { href: `${discountCodeEditPath(result.data.id)}?dodano=1` } };
    },
    update: (values, version) =>
      updateDiscountCode({ id: discountCode?.id, version, discountCode: values }),
  });
  const type = useWatch({ control: form.control, name: "discount.type" });
  // A used code keeps what it stood for; see updateDiscountCode().
  const locked = discountCode?.everUsed ?? false;

  return (
    <EditForm
      save={save}
      title={discountCode ? content.editTitle : content.addTitle}
      back={{ href: adminPaths.promotions, label: back }}
      addLabel={content.add}
      main={
        <>
          <SectionCard title={content.basics}>
            {locked && <FormAlert tone="info">{content.usedNote}</FormAlert>}
            <Input
              label={content.code}
              hint={content.codeHint}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={32}
              readOnly={locked}
              className="font-mono uppercase"
              {...fieldProps(form, "code")}
            />
            {!locked && (
              <fieldset className="grid gap-3 sm:grid-cols-3">
                <legend className="mb-1.5 text-sm font-semibold">{content.type}</legend>
                {Object.values(DiscountType).map((option) => (
                  <RadioCard
                    key={option}
                    label={content.types[option]}
                    value={option}
                    {...form.register("discount.type", {
                      onChange: ({ target }: ChangeEvent<HTMLInputElement>) => {
                        form.clearErrors("discount.value");
                        // Free shipping covers the whole order; its scope is not on the screen.
                        if (target.value === DiscountType.FREE_SHIPPING)
                          form.setValue("scope.kind", "all");
                      },
                    })}
                  />
                ))}
              </fieldset>
            )}
            {type !== DiscountType.FREE_SHIPPING && (
              <Input
                label={type === DiscountType.PERCENT ? content.percent : content.amount}
                inputMode={type === DiscountType.PERCENT ? "numeric" : "decimal"}
                autoComplete="off"
                readOnly={locked}
                {...fieldProps(form, "discount.value")}
              />
            )}
            <p className="text-sm text-muted">{content.noStacking}</p>
          </SectionCard>
          {type === DiscountType.FREE_SHIPPING ? (
            <SectionCard title={scope.title}>
              <p className="text-muted">{scope.freeShipping}</p>
            </SectionCard>
          ) : (
            <ScopeSection form={form} choices={choices} />
          )}
        </>
      }
      side={
        <>
          <ValiditySection form={form} />
          <SectionCard title={content.limits}>
            <Input
              label={content.minCart}
              hint={content.minCartHint}
              inputMode="decimal"
              autoComplete="off"
              {...fieldProps(form, "minCart")}
            />
            <Input
              label={content.maxUses}
              hint={content.limitHint}
              inputMode="numeric"
              autoComplete="off"
              {...fieldProps(form, "maxUses")}
            />
            <Input
              label={content.maxUsesPerCustomer}
              hint={content.limitHint}
              inputMode="numeric"
              autoComplete="off"
              {...fieldProps(form, "maxUsesPerCustomer")}
            />
            <Checkbox label={content.firstOrderOnly} {...form.register("firstOrderOnly")} />
          </SectionCard>
        </>
      }
    />
  );
}
