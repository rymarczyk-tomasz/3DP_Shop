import { Input } from "@/components/ui/Input";
import { adminRefundsContent } from "@/content/pl/admin-refunds";

const { transfer: content } = adminRefundsContent;

export type Transfer = { day: string; reference: string };

type TransferFieldsProps = {
  value: Transfer;
  onChange: (value: Transfer) => void;
  days: { min: string; max: string };
  withReference: boolean;
};

// The bank transfer the admin has already made by hand.
export function TransferFields({ value, onChange, days, withReference }: TransferFieldsProps) {
  return (
    <>
      <Input
        type="date"
        label={content.day}
        value={value.day}
        min={days.min}
        max={days.max}
        required
        onChange={(event) => onChange({ ...value, day: event.target.value })}
      />
      {withReference && (
        <Input
          label={content.reference}
          hint={content.referenceHint}
          value={value.reference}
          maxLength={140}
          autoComplete="off"
          onChange={(event) => onChange({ ...value, reference: event.target.value })}
        />
      )}
    </>
  );
}
