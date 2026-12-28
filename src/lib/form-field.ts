import { get, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";

// Everything a field component needs from react-hook-form: the registration and the message.
export function fieldProps<Input extends FieldValues, Output>(
  { register, formState }: Pick<UseFormReturn<Input, unknown, Output>, "register" | "formState">,
  name: Path<Input>,
) {
  return { ...register(name), error: fieldErrorOf(formState.errors, name) };
}

// The message at a path, also one that leads into a union.
export function fieldErrorOf(errors: object, path: string): string | undefined {
  return (get(errors, path) as { message?: string } | undefined)?.message;
}
