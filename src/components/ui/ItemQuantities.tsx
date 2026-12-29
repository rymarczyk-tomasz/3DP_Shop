"use client";

import { Select } from "./Select";

export type QuantityItem = { id: string; name: string; note: string; max: number };

type ItemQuantitiesProps = {
  items: readonly QuantityItem[];
  values: Readonly<Record<string, number>>;
  onChange: (values: Record<string, number>) => void;
  selectLabel: string;
};

// How many pieces of each order item: the customer's return form and the refund in the panel.
export function ItemQuantities({ items, values, onChange, selectLabel }: ItemQuantitiesProps) {
  return items.map((item) => (
    <div
      key={item.id}
      className="grid gap-2 rounded-option bg-bg p-3 sm:grid-cols-[1fr_9rem] sm:items-end"
    >
      <div className="min-w-0">
        <p className="font-semibold break-words">{item.name}</p>
        <p className="text-sm text-muted">{item.note}</p>
      </div>
      {item.max > 0 && (
        <Select
          label={
            // The name is already on the left; only screen readers need it again.
            <>
              {selectLabel}
              <span className="sr-only">: {item.name}</span>
            </>
          }
          className="sm:w-36"
          value={values[item.id] ?? 0}
          onChange={(event) => onChange({ ...values, [item.id]: Number(event.target.value) })}
        >
          {Array.from({ length: item.max + 1 }, (_, count) => (
            <option key={count} value={count}>
              {count}
            </option>
          ))}
        </Select>
      )}
    </div>
  ));
}
