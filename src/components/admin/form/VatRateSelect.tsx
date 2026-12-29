import type { ComponentProps } from "react";
import { Select } from "@/components/ui/Select";
import { adminFormContent } from "@/content/pl/admin-form";
import { vatRates } from "@/lib/validation/form-fields";

const { vat: content } = adminFormContent;

export function VatRateSelect(props: Omit<ComponentProps<typeof Select>, "label" | "children">) {
  return (
    <Select label={content.label} {...props}>
      {vatRates.map((rate) => (
        <option key={rate} value={rate}>
          {content.rate(rate)}
        </option>
      ))}
    </Select>
  );
}
