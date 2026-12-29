import { Plus } from "lucide-react";
import { useRef } from "react";
import { useFieldArray } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { Textarea } from "@/components/ui/Textarea";
import { adminFormContent } from "@/content/pl/admin-form";
import { fieldProps } from "@/lib/form-field";
import type { FaqEntry } from "@/lib/types/catalog";
import { maxFaqs } from "@/lib/validation/form-fields";
import { focusLater } from "./focus-later";
import { formPart, type FormWith } from "./form-part";
import { OrderButtons } from "./OrderButtons";

const { faq: content } = adminFormContent;

type FaqPart = { faqs: FaqEntry[] };

type FaqFieldsProps<Whole extends FaqPart, Output> = {
  form: FormWith<Whole, Output>;
  // What an empty list means for the page.
  empty: string;
};

export function FaqFields<Whole extends FaqPart, Output>({
  form: whole,
  empty,
}: FaqFieldsProps<Whole, Output>) {
  const form = formPart<FaqPart>()(whole);
  const { fields, append, move, remove } = useFieldArray({ control: form.control, name: "faqs" });
  const addButton = useRef<HTMLButtonElement>(null);
  return (
    <SectionCard title={content.title}>
      {fields.length === 0 && <p className="text-muted">{empty}</p>}
      {fields.map((field, index) => (
        <fieldset key={field.id} className="flex flex-col gap-3 border-b border-border pb-4">
          <legend className="sr-only">{content.item(index + 1)}</legend>
          <div className="flex items-center justify-between gap-3">
            <span aria-hidden className="text-sm text-muted">
              {content.item(index + 1)}
            </span>
            <OrderButtons
              labels={content}
              index={index}
              count={fields.length}
              onMove={(to) => move(index, to)}
              onRemove={() => {
                remove(index);
                focusLater(addButton);
              }}
            />
          </div>
          <Input label={content.question} {...fieldProps(form, `faqs.${index}.question`)} />
          <Textarea label={content.answer} {...fieldProps(form, `faqs.${index}.answer`)} />
        </fieldset>
      ))}
      <Button
        ref={addButton}
        variant="secondary"
        size="sm"
        disabled={fields.length >= maxFaqs}
        onClick={() => append({ question: "", answer: "" })}
      >
        <Plus aria-hidden className="size-4" />
        {content.add}
      </Button>
    </SectionCard>
  );
}
