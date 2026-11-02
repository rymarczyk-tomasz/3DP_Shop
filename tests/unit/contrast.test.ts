import { describe, expect, it } from "vitest";
import { themeColors } from "./helpers/tokens";

function channel(value: number): number {
  const scaled = value / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) =>
    channel(Number.parseInt(hex.slice(start, start + 2), 16)),
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: string, second: string): number {
  const [lighter = 0, darker = 0] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

const TEXT = 4.5;
const UI = 3;
const backgrounds = ["bg", "surface", "surface-2", "admin-bg", "admin-sidebar"];

type Pair = { foreground: string; background: string; minimum: number };

function onBackgrounds(foregrounds: string[], surfaces: string[], minimum: number): Pair[] {
  return foregrounds.flatMap((foreground) =>
    surfaces.map((background) => ({ foreground, background, minimum })),
  );
}

// The contrast table in docs/DESIGN.md, plus the pairs used by the components.
const pairs: Pair[] = [
  ...onBackgrounds(
    ["text", "muted", "accent-text", "success", "danger", "info"],
    backgrounds,
    TEXT,
  ),
  ...onBackgrounds(["text", "muted"], ["accent-soft"], TEXT),
  { foreground: "text", background: "border", minimum: TEXT },
  { foreground: "success", background: "success-soft", minimum: TEXT },
  { foreground: "danger", background: "danger-soft", minimum: TEXT },
  { foreground: "info", background: "info-soft", minimum: TEXT },
  { foreground: "on-accent", background: "accent", minimum: TEXT },
  { foreground: "on-accent-ui", background: "accent-ui", minimum: TEXT },
  { foreground: "accent-soft-text", background: "accent-soft", minimum: TEXT },
  { foreground: "on-inverse", background: "inverse", minimum: TEXT },
  ...onBackgrounds(
    ["border-strong", "accent-ui", "danger-border"],
    [...backgrounds, "accent-soft"],
    UI,
  ),
];

describe.each([
  ["light", themeColors(":root")],
  ["dark", themeColors(".dark")],
] as const)("%s theme contrast", (_name, colors) => {
  it.each(pairs)(
    "$foreground on $background reaches $minimum:1",
    ({ foreground, background, minimum }) => {
      const foregroundColor = colors[foreground];
      const backgroundColor = colors[background];

      expect(foregroundColor, `${foreground} must be defined`).toBeDefined();
      expect(backgroundColor, `${background} must be defined`).toBeDefined();
      expect(contrast(foregroundColor ?? "", backgroundColor ?? "")).toBeGreaterThanOrEqual(
        minimum,
      );
    },
  );
});
