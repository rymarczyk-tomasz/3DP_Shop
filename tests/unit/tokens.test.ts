import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../../design/tokens.css", import.meta.url), "utf8");

function block(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  const end = css.indexOf("\n}", start);
  return css.slice(start, end);
}

function tokenNames(source: string): string[] {
  return [...source.matchAll(/^\s*(--token-[a-z0-9-]+):/gm)].map((match) => match[1] ?? "");
}

const lightTheme = block(":root");
const darkTheme = block(".dark");
const theme = block("@theme inline");
const allTokens = new Set(tokenNames(css));

describe("design tokens", () => {
  it("defines the same colours in both themes", () => {
    expect(tokenNames(darkTheme).sort()).toEqual(tokenNames(lightTheme).sort());
  });

  it("removes the default Tailwind palette", () => {
    expect(theme).toContain("--color-*: initial;");
  });

  it("maps every theme value to an existing raw token, so @theme has no cycles", () => {
    const mappings = [...theme.matchAll(/^\s*(--[a-z0-9-]+): var\((--[a-z0-9-]+)\);/gm)];

    expect(mappings.length).toBeGreaterThan(0);
    for (const [, name, target] of mappings) {
      expect(target, `${name} must point at a raw token`).toMatch(/^--token-/);
      expect(allTokens.has(target ?? ""), `${target} must be defined`).toBe(true);
    }
  });

  it("reads fonts from the next/font variables", () => {
    expect(css).toContain("--token-font-display: var(--font-barlow-condensed)");
    expect(css).toContain("--token-font-body: var(--font-barlow)");
  });
});
