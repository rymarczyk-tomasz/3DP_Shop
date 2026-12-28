export type SearchParams = Record<string, string | string[] | undefined>;

// A parameter given twice in the address counts once.
export function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

// ?strona= of a list; the first page for anything else.
export function parsePage(value: string | string[] | undefined): number {
  const page = Number(firstValue(value));
  return Number.isInteger(page) && page > 1 && page < 100_000 ? page : 1;
}
