import type { FieldValues } from "react-hook-form";
import { formPart, type FormWith } from "@/components/admin/form/form-part";
import { Input } from "@/components/ui/Input";
import { settingsFormContent } from "@/content/pl/settings-form";
import { fieldProps } from "@/lib/form-field";

const { confirmation: content } = settingsFormContent;

type ConfirmationValues = { password: string; code: string };

export const emptyConfirmation: ConfirmationValues = { password: "", code: "" };

type ConfirmationFieldsProps<Values extends FieldValues, Output> = {
  form: FormWith<Values, Output>;
};

// The password and the code from the app, for a change that asks for them again.
export function ConfirmationFields<Values extends ConfirmationValues, Output>({
  form: whole,
}: ConfirmationFieldsProps<Values, Output>) {
  const form = formPart<ConfirmationValues>()(whole);
  return (
    <fieldset className="flex min-w-0 flex-col gap-4 border-t border-border pt-4">
      <legend className="sr-only">{content.intro}</legend>
      <p aria-hidden className="text-sm text-muted">
        {content.intro}
      </p>
      <Input
        label={content.password}
        type="password"
        autoComplete="current-password"
        {...fieldProps(form, "password")}
      />
      <Input
        label={content.code}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={7}
        {...fieldProps(form, "code")}
      />
    </fieldset>
  );
}
