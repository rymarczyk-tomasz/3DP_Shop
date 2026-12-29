import type { FieldValues, UseFormReturn } from "react-hook-form";

// A form that has at least the fields of Part, whatever else it has.
export type FormWith<Whole extends FieldValues, Output> = UseFormReturn<Whole, unknown, Output>;

// react-hook-form types a form by all of its fields, so a section shared by two forms cannot name
// the few it needs. The parameter only accepts a form that really has them.
export function formPart<Part extends FieldValues>() {
  return <Whole extends Part, Output>(form: FormWith<Whole, Output>) =>
    form as unknown as UseFormReturn<Part>;
}
