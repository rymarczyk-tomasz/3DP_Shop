import type { ComponentProps } from "react";
import { Button } from "@/components/ui/Button";
import { StatusLine, type FormStatus } from "@/components/ui/StatusLine";

type SubmitRowProps = Pick<ComponentProps<typeof Button>, "variant"> & {
  label: string;
  pending: boolean;
  status: FormStatus | null;
};

// The end of an account form: the button and the result next to it.
export function SubmitRow({ label, pending, status, variant }: SubmitRowProps) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button type="submit" variant={variant} disabled={pending}>
        {label}
      </Button>
      <StatusLine status={status} />
    </div>
  );
}
