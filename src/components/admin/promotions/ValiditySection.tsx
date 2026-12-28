import { formPart, type FormWith } from "@/components/admin/form/form-part";
import { SwitchField } from "@/components/admin/form/SwitchField";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { promotionFormContent } from "@/content/pl/promotion-forms";
import { fieldProps } from "@/lib/form-field";
import type { DayRange } from "@/lib/pricing/day-range";

const { validity: content } = promotionFormContent;

type ValidityPart = { days: DayRange; active: boolean };

export function ValiditySection<Whole extends ValidityPart, Output>({
  form: whole,
}: {
  form: FormWith<Whole, Output>;
}) {
  const form = formPart<ValidityPart>()(whole);
  return (
    <SectionCard title={content.title}>
      <SwitchField form={form} name="active" label={content.active} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={content.from} type="date" {...fieldProps(form, "days.from")} />
        <Input label={content.to} type="date" {...fieldProps(form, "days.to")} />
      </div>
      <p className="text-sm text-muted">{content.hint}</p>
    </SectionCard>
  );
}
