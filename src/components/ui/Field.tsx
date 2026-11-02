import type { ReactNode } from "react";

// text-base keeps fields at 16 px, the size below which iOS Safari zooms in on focus.
export const fieldControlStyles =
  "w-full rounded-field border border-border-strong bg-bg px-4 text-base text-text " +
  "placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-50 " +
  "aria-invalid:border-danger-border";

export type FieldMessages = {
  hint?: string;
  error?: string;
};

export function fieldDescriptionProps(id: string, { hint, error }: FieldMessages) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return { "aria-describedby": describedBy, "aria-invalid": error ? true : undefined };
}

type FieldProps = FieldMessages & {
  id: string;
  label: string;
  children: ReactNode;
};

export function Field({ id, label, hint, error, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-sm text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
