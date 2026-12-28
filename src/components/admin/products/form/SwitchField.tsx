import { Controller, type FieldPathByValue } from "react-hook-form";
import { Switch } from "@/components/ui/Switch";
import type { ProductFormInput } from "@/lib/validation/product-form";
import type { FormSectionProps } from "./product-form-type";

type SwitchFieldProps = FormSectionProps & {
  name: FieldPathByValue<ProductFormInput, boolean>;
  label: string;
};

export function SwitchField({ form, name, label }: SwitchFieldProps) {
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field: { value, onChange, ref, onBlur } }) => (
        <Switch
          ref={ref}
          checked={value}
          onCheckedChange={onChange}
          onBlur={onBlur}
          label={<span className="font-semibold">{label}</span>}
        />
      )}
    />
  );
}
