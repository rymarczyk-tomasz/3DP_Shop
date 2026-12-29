import dynamic from "next/dynamic";
import { useId } from "react";
import { Controller, type FieldPath, type FieldValues } from "react-hook-form";
import { FieldError } from "@/components/ui/Field";
import { adminFormContent } from "@/content/pl/admin-form";
import type { RichTextKind } from "@/lib/types/rich-text";
import type { FormWith } from "./form-part";

// The editor is a large library, so it loads apart from the page. It needs a browser.
const RichTextEditor = dynamic(
  () => import("./RichTextEditor").then((module) => module.RichTextEditor),
  {
    ssr: false,
    loading: () => (
      <p className="flex min-h-64 items-center justify-center rounded-field border border-border-strong bg-bg text-muted">
        {adminFormContent.editor.loading}
      </p>
    ),
  },
);

type RichTextFieldProps<Values extends FieldValues, Output> = {
  form: FormWith<Values, Output>;
  name: FieldPath<Values>;
  label: string;
  hint?: string;
  // An article also has two levels of headings and photos.
  kind?: RichTextKind;
};

export function RichTextField<Values extends FieldValues, Output>({
  form,
  name,
  label,
  hint,
  kind,
}: RichTextFieldProps<Values, Output>) {
  const labelId = useId();
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <div className="flex flex-col gap-1.5">
          <span id={labelId} className="text-sm font-semibold">
            {label}
          </span>
          <RichTextEditor
            ref={field.ref}
            kind={kind}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            labelId={labelId}
            errorId={fieldState.error && `${labelId}-error`}
          />
          {hint && <p className="text-sm text-muted">{hint}</p>}
          {fieldState.error && (
            <FieldError id={`${labelId}-error`}>{fieldState.error.message}</FieldError>
          )}
        </div>
      )}
    />
  );
}
