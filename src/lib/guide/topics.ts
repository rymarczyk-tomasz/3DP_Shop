import { slugify } from "@/lib/slug";

// The topics of an article (Article.tags). The address of a filter holds the slug of one, so
// "Druk 3D" and "druk 3d" are the same topic.

export type Topic = { slug: string; label: string };

// "Szafa na broń, Druk 3D" as typed in the panel.
export function parseTopics(text: string): string[] {
  const topics = new Map<string, string>();
  for (const part of text.split(",")) {
    const label = part.trim().replace(/\s+/g, " ");
    const slug = slugify(label);
    if (slug && !topics.has(slug)) topics.set(slug, label);
  }
  return [...topics.values()];
}

export const hasTopic = ({ topics }: { topics: readonly string[] }, slug: string) =>
  topics.some((topic) => slugify(topic) === slug);

// Every topic in use, in alphabetical order.
export function topicsOf(articles: readonly { topics: readonly string[] }[]): Topic[] {
  const labels = new Map<string, string>();
  for (const label of articles.flatMap(({ topics }) => topics)) {
    const slug = slugify(label);
    if (!labels.has(slug)) labels.set(slug, label);
  }
  return [...labels]
    .map(([slug, label]) => ({ slug, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "pl"));
}
