import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getSitemapEntries } from "@/lib/catalog/cached";
import { absoluteUrl } from "@/lib/seo/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Generated per request, so the build needs no database.
  await connection();

  const entries = await getSitemapEntries();
  return [
    { url: absoluteUrl("/") },
    ...entries.map(({ path, lastModified }) => ({
      url: absoluteUrl(path),
      ...(lastModified ? { lastModified } : {}),
    })),
  ];
}
