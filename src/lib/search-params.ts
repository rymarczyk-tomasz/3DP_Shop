export type SearchParams = Record<string, string | string[] | undefined>;

// A parameter given twice in the address counts once.
export function firstValue<T>(value: T | T[]): T | undefined {
  return Array.isArray(value) ? value[0] : value;
}

// ?strona= of a list; the first page for anything else, also past the last page a list can have.
export function parsePage(value: string | string[] | undefined, lastPage = 99_999): number {
  const page = Number(firstValue(value));
  return Number.isInteger(page) && page > 1 && page <= lastPage ? page : 1;
}
