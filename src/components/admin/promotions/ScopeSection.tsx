import { useState } from "react";
import { useWatch } from "react-hook-form";
import { formPart, type FormWith } from "@/components/admin/form/form-part";
import { Checkbox } from "@/components/ui/Checkbox";
import { FieldError } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { RadioCard } from "@/components/ui/RadioCard";
import { SectionCard } from "@/components/ui/SectionCard";
import { promotionFormContent } from "@/content/pl/promotion-forms";
import { fieldErrorOf } from "@/lib/form-field";
import type { ScopeChoice, ScopeChoices } from "@/lib/types/admin-promotions";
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
  const [phrase, setPhrase] = useState("");
  // What was already chosen comes first; the order stays put while the admin clicks.
  const [products] = useState(() => {
    const chosen = new Set(form.getValues("scope.productIds"));
    const rank = ({ id }: ScopeChoice) => (chosen.has(id) ? 0 : 1);
    return choices.products.toSorted((a, b) => rank(a) - rank(b));
  });
  const error = fieldErrorOf(form.formState.errors, "scope.kind");
  const errorId = "scope-error";

  const matches = ({ name }: ScopeChoice) =>
    name.toLocaleLowerCase("pl").includes(phrase.trim().toLocaleLowerCase("pl"));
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
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">{content.products}</legend>
            <Input
              label={content.search}
              type="search"
              autoComplete="off"
              value={phrase}
              onChange={(event) => setPhrase(event.target.value)}
              onKeyDown={(event) => {
                // The key looks for a product here, it does not save the form.
                if (event.key === "Enter") event.preventDefault();
              }}
            />
            {!products.some(matches) && <p className="text-sm text-muted">{content.noMatches}</p>}
            {/* Hidden, not removed: a chosen product stays chosen while another one is looked for. */}
            <ul className="max-h-80 overflow-y-auto overscroll-contain rounded-field border border-border px-3">
              {products.map((product) => (
                <li key={product.id} hidden={!matches(product)}>
                  <Checkbox
                    compact
                    label={product.deleted ? `${product.name} ${content.deleted}` : product.name}
                    value={product.id}
                    {...choice("scope.productIds")}
                  />
                </li>
              ))}
            </ul>
          </fieldset>
        </>
      )}
    </SectionCard>
  );
}
