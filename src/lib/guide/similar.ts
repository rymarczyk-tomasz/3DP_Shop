import { hasTopic } from "@/lib/guide/topics";
import { slugify } from "@/lib/slug";

const similarLimit = 3;

type Comparable = { id: string; topics: readonly string[]; productIds: readonly string[] };

// The articles closest to one: shared topics count before shared products, and the newest ones
// fill what is left. `others` come newest first; the sort keeps that order between equals.
export function similarTo<T extends Comparable>(article: Comparable, others: readonly T[]): T[] {
  const products = new Set(article.productIds);
  const score = (other: T) =>
    article.topics.filter((topic) => hasTopic(other, slugify(topic))).length * 100 +
    other.productIds.filter((id) => products.has(id)).length;
  return others
    .filter(({ id }) => id !== article.id)
    .toSorted((a, b) => score(b) - score(a))
    .slice(0, similarLimit);
}
