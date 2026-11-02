import { describe, expect, it } from "vitest";
import { themeColors as metaColors } from "@/lib/theme-colors";
import { themeColors } from "./helpers/tokens";

describe("theme-color values", () => {
  it("match the page background tokens", () => {
    expect(metaColors.light).toBe(themeColors(":root").bg);
    expect(metaColors.dark).toBe(themeColors(".dark").bg);
  });
});
