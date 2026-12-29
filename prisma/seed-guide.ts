import { z } from "zod";
import { db } from "../src/lib/db";
import { richTextToPlain } from "../src/lib/rich-text/plain";
import { siteName } from "../src/lib/seo/site";
import { readSetting, writeSetting } from "../src/lib/settings/store-settings";
import { guideDrafts } from "./guide-drafts";

// The slugs of the drafts that were added once.
const seededDraftsKey = "seededGuideDrafts";
const seededDraftsSchema = z.array(z.string());

// Adds the first articles of the guide as drafts, each of them once in the life of a shop. One the
// owner edited, renamed, published or deleted is never written again.
export function seedGuideDrafts(): Promise<number> {
  return db.$transaction(async (tx) => {
    const seeded = (await readSetting(seededDraftsKey, seededDraftsSchema, tx)) ?? [];
    let added = 0;
    for (const { slug, topics, body, ...draft } of guideDrafts) {
      if (seeded.includes(slug)) continue;
      if (await tx.article.findUnique({ where: { slug }, select: { id: true } })) continue;
      await tx.article.create({
        data: {
          ...draft,
          slug,
          body: richTextToPlain(body),
          bodyRich: body,
          author: siteName,
          tags: topics,
          published: false,
        },
      });
      added += 1;
    }
    await writeSetting(tx, seededDraftsKey, [
      ...new Set([...seeded, ...guideDrafts.map(({ slug }) => slug)]),
    ]);
    return added;
  });
}
