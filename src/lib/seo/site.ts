export const siteName = "3DP";

// A NEXT_PUBLIC_ variable that is set during the build is written into the code. The Docker build
// leaves it unset, so the server reads it at start and one image serves staging and production.
// Only server code may use the address, and a page that shows it must not be prerendered.
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(
  /\/$/,
  "",
);

export function absoluteUrl(path: string): string {
  return `${siteUrl}${path}`;
}
