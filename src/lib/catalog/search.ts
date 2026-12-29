import { Prisma } from "@/generated/prisma/client";

const maxSearchTerms = 8;

export function splitSearchTerms(query: string): string[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return [...new Set(terms)].slice(0, maxSearchTerms);
}

export function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, "\\$&");
}

// True for rows where every term appears in at least one of the columns, whatever the case and
// the Polish accents. The columns are SQL written in the code, never input.
export function matchesEveryTerm(
  columns: readonly Prisma.Sql[],
  terms: readonly string[],
): Prisma.Sql {
  const conditions = terms.map((term) => {
    const pattern = `%${escapeLikePattern(term)}%`;
    const matches = columns.map(
      (column) =>
        Prisma.sql`unaccent(lower(${column})) ILIKE unaccent(lower(${pattern}::text)) ESCAPE '\\'`,
    );
    return Prisma.sql`(${Prisma.join(matches, " OR ")})`;
  });
  return Prisma.join(conditions, " AND ");
}
