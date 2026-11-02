import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const sourceRoot = fileURLToPath(new URL("../../src", import.meta.url));

const sourceFiles = readdirSync(sourceRoot, { recursive: true, encoding: "utf8" })
  .filter((file) => /\.(css|tsx?)$/.test(file) && !file.includes("generated"))
  .map((file) => ({ file, source: readFileSync(join(sourceRoot, file), "utf8") }));

describe("Safari and iOS source rules", () => {
  it("scans the application sources", () => {
    expect(sourceFiles.length).toBeGreaterThan(10);
  });

  it.each(sourceFiles)("$file avoids viewport heights that break on iOS", ({ source }) => {
    expect(source).not.toMatch(/\b100vh\b|\b(min-|max-)?h-screen\b/);
  });
});
