import { formPart, type FormWith } from "@/components/admin/form/form-part";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { fieldProps } from "@/lib/form-field";

type NamePart = { name: string; percent: string };

type NameSectionProps<Whole extends NamePart, Output> = {
  form: FormWith<Whole, Output>;
  texts: Record<"basics" | "name" | "nameHint" | "percent" | "rules", string>;
};

// The name and the percent of an automatic promotion.
export function NameSection<Whole extends NamePart, Output>({
  form: whole,
  texts,
}: NameSectionProps<Whole, Output>) {
  const form = formPart<NamePart>()(whole);
  return (
    <SectionCard title={texts.basics}>
      <Input
        label={texts.name}
        hint={texts.nameHint}
        autoComplete="off"
        {...fieldProps(form, "name")}
      />
      <Input
        label={texts.percent}
        inputMode="numeric"
        autoComplete="off"
        {...fieldProps(form, "percent")}
      />
      <p className="text-sm text-muted">{texts.rules}</p>
    </SectionCard>
  );
}
