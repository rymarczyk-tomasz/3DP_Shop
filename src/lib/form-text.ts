// The text of an uncontrolled field; an empty string when the field is missing.
export function formText(form: FormData, name: string): string {
  return String(form.get(name) ?? "");
}
