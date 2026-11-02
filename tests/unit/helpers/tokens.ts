import { readFileSync } from "node:fs";

export const tokensCss = readFileSync(
  new URL("../../../design/tokens.css", import.meta.url),
  "utf8",
);

export function cssBlock(selector: string): string {
  const start = tokensCss.indexOf(`${selector} {`);
  const end = tokensCss.indexOf("\n}", start);
  return tokensCss.slice(start, end);
}

export function themeColors(selector: ":root" | ".dark"): Record<string, string> {
  const matches = cssBlock(selector).matchAll(/--token-([a-z0-9-]+):\s*(#[0-9a-f]{6});/g);
  return Object.fromEntries([...matches].map((match) => [match[1], match[2]]));
}
