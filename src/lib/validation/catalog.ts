import { z } from "zod";
import { catalogSorts, defaultCatalogSort } from "@/lib/catalog/listing";

const maxSearchLength = 100;

export type RawSearchParams = Record<string, string | string[] | undefined>;

// A repeated parameter arrives as an array, and only the first value counts.
const firstValue = (value: unknown) => (Array.isArray(value) ? value[0] : value);

const pageSchema = z.preprocess(firstValue, z.coerce.number().int().min(1).max(10_000)).catch(1);

const catalogQuerySchema = z.object({
  sort: z.preprocess(firstValue, z.enum(catalogSorts)).catch(defaultCatalogSort),
  page: pageSchema,
  gotowe: z
    .preprocess(firstValue, z.literal("1"))
    .transform(() => true)
    .catch(false),
});

const searchQuerySchema = z.object({
  q: z
    .preprocess(firstValue, z.string())
    .transform((query) => query.trim().slice(0, maxSearchLength))
    .catch(""),
  page: pageSchema,
});

export const slugSchema = z
  .string()
  .max(200)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export function parseCatalogQuery(searchParams: RawSearchParams) {
  const { sort, page, gotowe } = catalogQuerySchema.parse(searchParams);
  return { sort, page, readyOnly: gotowe };
}

export function parseSearchQuery(searchParams: RawSearchParams) {
  return searchQuerySchema.parse(searchParams);
}
