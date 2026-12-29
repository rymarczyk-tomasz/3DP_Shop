import { useWatch } from "react-hook-form";
import { formPart, type FormWith } from "@/components/admin/form/form-part";
import { ProductChoices } from "@/components/admin/form/ProductChoices";
import { Checkbox } from "@/components/ui/Checkbox";
import { FieldError } from "@/components/ui/Field";
import { RadioCard } from "@/components/ui/RadioCard";
import { SectionCard } from "@/components/ui/SectionCard";
import { promotionFormContent } from "@/content/pl/promotion-forms";
import { fieldErrorOf } from "@/lib/form-field";
import type { ScopeChoices } from "@/lib/types/admin-promotions";
import type { ScopeInput } from "@/lib/validation/promotion-forms";

const { scope: content } = promotionFormContent;

type ScopePart = { scope: ScopeInput };

type ScopeSectionProps<Whole extends ScopePart, Output> = {
  form: FormWith<Whole, Output>;
  choices: ScopeChoices;
};

// Which part of the shop a discount covers.
export function ScopeSection<Whole extends ScopePart, Output>({
  form: whole,
  choices,
}: ScopeSectionProps<Whole, Output>) {
  const form = formPart<ScopePart>()(whole);
  const kind = useWatch({ control: form.control, name: "scope.kind" });
  const error = fieldErrorOf(form.formState.errors, "scope.kind");
  const errorId = "scope-error";

  // The message is about the whole choice, so any part of it settles it.
  const choice = (list: "scope.categoryIds" | "scope.productIds") =>
    form.register(list, { onChange: () => form.clearErrors("scope.kind") });

  return (
    <SectionCard title={content.title}>
      <fieldset className="space-y-3" aria-describedby={error ? errorId : undefined}>
        <legend className="sr-only">{content.title}</legend>
        <RadioCard label={content.all} value="all" {...form.register("scope.kind")} />
        <RadioCard
          label={content.selected}
          description={content.selectedHint}
          value="selected"
          {...form.register("scope.kind")}
        />
      </fieldset>
      {error && <FieldError id={errorId}>{error}</FieldError>}
      {kind === "selected" && (
        <>
          <fieldset>
            <legend className="text-sm font-semibold">{content.categories}</legend>
            <ul className="grid gap-x-4 sm:grid-cols-2">
              {choices.categories.map(({ id, name }) => (
                <li key={id}>
                  <Checkbox compact label={name} value={id} {...choice("scope.categoryIds")} />
                </li>
              ))}
            </ul>
          </fieldset>
          <ProductChoices
            label={content.products}
            products={choices.products}
            chosen={form.getValues("scope.productIds")}
            field={choice("scope.productIds")}
          />
        </>
      )}
    </SectionCard>
  );
}
