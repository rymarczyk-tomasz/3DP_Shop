"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef } from "react";
import { useFieldArray } from "react-hook-form";
import { EditForm } from "@/components/admin/form/EditForm";
import { focusLater } from "@/components/admin/form/focus-later";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { SectionCard } from "@/components/ui/SectionCard";
import { Select } from "@/components/ui/Select";
import { adminPaths } from "@/content/pl/admin";
import { adminFormContent } from "@/content/pl/admin-form";
import { promotionFormContent } from "@/content/pl/promotion-forms";
import { fieldProps } from "@/lib/form-field";
import { maxBundleParts, minBundleParts } from "@/lib/pricing/promotion-config";
import type { ProductChoice } from "@/lib/types/admin";
import type { ScopeChoices } from "@/lib/types/admin-promotions";
import {
  bundleFormSchema,
  partValue,
  type BundleFormInput,
} from "@/lib/validation/promotion-forms";
import { NameSection } from "./NameSection";
import { usePromotionForm } from "./use-promotion-form";
import { ValiditySection } from "./ValiditySection";

const { bundle: content, back } = promotionFormContent;

const emptyBundle: BundleFormInput = {
  kind: "BUNDLE",
  name: "",
  percent: "",
  days: { from: "", to: "" },
  parts: Array.from({ length: minBundleParts }, () => ({ value: "" })),
  active: true,
};

type BundleFormProps = {
  promotion: { id: string; version: string; values: BundleFormInput } | null;
  choices: ScopeChoices;
  justAdded?: boolean;
};

export function BundleForm({ promotion, choices, justAdded }: BundleFormProps) {
  const { form, save } = usePromotionForm({
    schema: bundleFormSchema,
    promotion,
    empty: emptyBundle,
    added: justAdded ? content.added : null,
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "parts" });
  const addButton = useRef<HTMLButtonElement>(null);

  const options = (kind: "product" | "category", items: readonly ProductChoice[]) =>
    items.map(({ id, name, deleted }) => (
      <option key={id} value={partValue({ kind, id })}>
        {deleted ? `${name} ${adminFormContent.products.deleted}` : name}
      </option>
    ));

  return (
    <EditForm
      save={save}
      title={promotion ? content.editTitle : content.addTitle}
      back={{ href: adminPaths.promotions, label: back }}
      addLabel={content.add}
      main={
        <>
          <NameSection form={form} texts={content} />
          <SectionCard title={content.parts}>
            <p className="text-sm text-muted">{content.partsHint}</p>
            {fields.map((field, index) => (
              <div key={field.id} className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <Select
                    label={content.part(index + 1)}
                    {...fieldProps(form, `parts.${index}.value`)}
                  >
                    <option value="">{content.choose}</option>
                    <optgroup label={content.categories}>
                      {options("category", choices.categories)}
                    </optgroup>
                    <optgroup label={content.products}>
                      {options("product", choices.products)}
                    </optgroup>
                  </Select>
                </div>
                {fields.length > minBundleParts && (
                  <IconButton
                    variant="ghost"
                    // In line with the field, below its label.
                    className="mt-7"
                    label={content.removePart(index + 1)}
                    onClick={() => {
                      remove(index);
                      focusLater(addButton);
                    }}
                  >
                    <Trash2 aria-hidden className="size-5" />
                  </IconButton>
                )}
              </div>
            ))}
            <Button
              ref={addButton}
              variant="secondary"
              size="sm"
              disabled={fields.length >= maxBundleParts}
              onClick={() => append({ value: "" })}
            >
              <Plus aria-hidden className="size-4" />
              {content.addPart}
            </Button>
          </SectionCard>
        </>
      }
      side={<ValiditySection form={form} />}
    />
  );
}
