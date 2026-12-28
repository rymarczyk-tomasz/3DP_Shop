import { Controller, type Control, type FieldPathByValue, type FieldValues } from "react-hook-form";
import { Switch } from "@/components/ui/Switch";

type SwitchFieldProps<Values extends FieldValues, Output> = {
  form: { control: Control<Values, unknown, Output> };
  name: FieldPathByValue<Values, boolean>;
  label: string;
};

export function SwitchField<Values extends FieldValues, Output>({
  form,
  name,
  label,
}: SwitchFieldProps<Values, Output>) {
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
