const pluralRules = new Intl.PluralRules("pl-PL");

type PluralForms = { one: string; few: string; many: string };

export function plural(count: number, forms: PluralForms): string {
  const category = pluralRules.select(count);
  return category === "one" || category === "few" ? forms[category] : forms.many;
}
