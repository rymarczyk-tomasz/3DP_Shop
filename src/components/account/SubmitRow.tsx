import type { ComponentProps } from "react";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { StatusLine, type FormStatus } from "@/components/ui/StatusLine";

type SubmitRowProps = Pick<ComponentProps<typeof SubmitButton>, "variant"> & {
  label: string;
  pending: boolean;
  status: FormStatus | null;
};

// The end of an account form: the button and the result next to it.
export function SubmitRow({ label, pending, status, variant }: SubmitRowProps) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <SubmitButton variant={variant} disabled={pending}>
        {label}
      </SubmitButton>
      <StatusLine status={status} />
    </div>
  );
}
