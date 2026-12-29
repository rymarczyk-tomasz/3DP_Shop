export const siteName = "3DP";

// Not process.env.NEXT_PUBLIC_SITE_URL: the build would write its own value over it, and one image
// serves staging and production. Pages that show an address must not be prerendered.
const env: Record<string, string | undefined> = process.env;

export const siteUrl = (env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

export function absoluteUrl(path: string): string {
  return `${siteUrl}${path}`;
}
