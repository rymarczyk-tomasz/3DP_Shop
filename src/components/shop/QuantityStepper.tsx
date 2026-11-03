import { Minus, Plus } from "lucide-react";
import { IconButton } from "@/components/ui/IconButton";

type QuantityStepperProps = {
  value: number;
  max: number;
  onChange: (next: number) => void;
  labels: { decrease: string; increase: string; quantity: string };
  disabled?: boolean;
};

// Shared by the product page and the cart, so both show the same limit the same way.
export function QuantityStepper({ value, max, onChange, labels, disabled }: QuantityStepperProps) {
  return (
    <div className="flex items-center rounded-full bg-bg p-1">
      <IconButton
        variant="ghost"
        label={labels.decrease}
        disabled={disabled || value <= 1}
        onClick={() => onChange(value - 1)}
      >
        <Minus aria-hidden className="size-5" />
      </IconButton>
      <output aria-label={labels.quantity} className="w-8 text-center font-bold">
        {value}
      </output>
      <IconButton
        variant="ghost"
        label={labels.increase}
        disabled={disabled || value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Plus aria-hidden className="size-5" />
      </IconButton>
    </div>
  );
}
