import { isDeepStrictEqual } from "node:util";
import { Prisma } from "@/generated/prisma/client";
import { AdminActionError } from "@/lib/admin/action";
import type { FaqEntry } from "@/lib/types/catalog";
import { slugify } from "@/lib/slug";

// What saving a product and saving a category have in common.

type Tx = Prisma.TransactionClient;

export type SlugRefusal = "slug_taken" | "slug_deleted" | "slug_redirected";

type SlugRules = {
  // The address of a page with this slug.
  pathOf: (slug: string) => string;
  // The slug the page has now, or null for a new one.
  own: string | null;
  // Whether another product or category has it.
  holderOf: (slug: string) => Promise<SlugRefusal | null>;
  // For a name without letters and digits.
  fallback: string;
};

// The slug that was typed in, when it is free, or the first free one made from the name. Call
// under a lock that every save of the same kind takes, so nothing slips in between.
export async function chooseSlug(
  tx: Tx,
  { slug, name }: { slug: string; name: string },
  { pathOf, own, holderOf, fallback }: SlugRules,
): Promise<string> {
  async function refusalOf(candidate: string): Promise<SlugRefusal | null> {
    const holder = await holderOf(candidate);
    if (holder) return holder;
    const redirect = await tx.redirect.findUnique({ where: { fromPath: pathOf(candidate) } });
    // A page may take back an address it had before.
    const isForeign = redirect && !(own !== null && redirect.toPath === pathOf(own));
    return isForeign ? "slug_redirected" : null;
  }

  if (slug) {
    const refusal = slug === own ? null : await refusalOf(slug);
    if (refusal) throw new AdminActionError(refusal);
    return slug;
  }
  const base = slugify(name) || fallback;
  for (let number = 1; number <= 100; number += 1) {
    const candidate = number === 1 ? base : `${base}-${number}`;
    if (!(await refusalOf(candidate))) return candidate;
  }
  throw new AdminActionError<SlugRefusal>("slug_taken");
}

export const isSame = (before: unknown, after: unknown) =>
  JSON.stringify(before) === JSON.stringify(after);

export const faqsSelect = {
  orderBy: { sortOrder: "asc" },
  select: { question: true, answer: true },
} satisfies Prisma.Product$faqsArgs;

// Written anew when anything about them changed, the order included.
export async function saveFaqs(
  tx: Tx,
  owner: { productId: string } | { categoryId: string },
  before: readonly FaqEntry[],
  faqs: readonly FaqEntry[],
): Promise<void> {
  if (isSame(before, faqs)) return;
  await tx.faqItem.deleteMany({ where: owner });
  await tx.faqItem.createMany({
    data: faqs.map((faq, sortOrder) => ({ ...faq, ...owner, sortOrder })),
  });
}

// The audit log names long texts instead of quoting them.
export function changedFields<T, K extends keyof T>(
  fields: readonly K[],
  before: T,
  after: T,
): K[] {
  return fields.filter((field) => !isDeepStrictEqual(before[field], after[field]));
}
