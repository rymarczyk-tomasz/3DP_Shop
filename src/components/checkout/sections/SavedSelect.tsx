import { Select } from "@/components/ui/Select";

type SavedSelectProps = {
  label: string;
  options: { id: string; label: string }[];
  onChoose: (id: string) => void;
  // Shown, and chosen, while `value` is empty.
  placeholder?: string;
  // Follows the form when given; otherwise the select starts at the first option.
  value?: string;
};

// Picks one of the customer's saved addresses, points or companies; hidden when there is no choice.
export function SavedSelect({ label, options, onChoose, placeholder, value }: SavedSelectProps) {
  if (options.length < 2) return null;
  return (
    <div className="sm:max-w-md">
      <Select
        label={label}
        {...(value === undefined ? { defaultValue: options[0]?.id } : { value })}
        onChange={(event) => onChoose(event.target.value)}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </Select>
    </div>
  );
}
