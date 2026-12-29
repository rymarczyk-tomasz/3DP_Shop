import { useState } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { Checkbox } from "@/components/ui/Checkbox";
import { Input } from "@/components/ui/Input";
import { adminFormContent } from "@/content/pl/admin-form";
import type { ProductChoice } from "@/lib/types/admin";

const { products: content } = adminFormContent;

type ProductChoicesProps = {
  label: string;
  products: readonly ProductChoice[];
  // What was chosen when the list opened.
  chosen: readonly string[];
  // The registration of the field that holds the ids.
  field: UseFormRegisterReturn;
  errorId?: string;
};

// Choosing products of the shop, with a search. Used by the scope of a discount and by an article.
export function ProductChoices({ label, products, chosen, field, errorId }: ProductChoicesProps) {
  const [phrase, setPhrase] = useState("");
  // What was already chosen comes first; the order stays put while the admin clicks.
  const [ordered] = useState(() => {
    const first = new Set(chosen);
    const rank = ({ id }: ProductChoice) => (first.has(id) ? 0 : 1);
    return products.toSorted((a, b) => rank(a) - rank(b));
  });
  const matches = ({ name }: ProductChoice) =>
    name.toLocaleLowerCase("pl").includes(phrase.trim().toLocaleLowerCase("pl"));

  return (
    <fieldset className="space-y-2" aria-describedby={errorId}>
      <legend className="text-sm font-semibold">{label}</legend>
      <Input
        label={content.search}
        type="search"
        autoComplete="off"
        value={phrase}
        onChange={(event) => setPhrase(event.target.value)}
        onKeyDown={(event) => {
          // The key looks for a product here, it does not save the form.
          if (event.key === "Enter") event.preventDefault();
        }}
      />
      {!ordered.some(matches) && <p className="text-sm text-muted">{content.noMatches}</p>}
      {/* Hidden, not removed: a chosen product stays chosen while another one is looked for. */}
      <ul className="max-h-80 overflow-y-auto overscroll-contain rounded-field border border-border px-3">
        {ordered.map((product) => (
          <li key={product.id} hidden={!matches(product)}>
            <Checkbox
              compact
              label={product.deleted ? `${product.name} ${content.deleted}` : product.name}
              value={product.id}
              {...field}
            />
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
