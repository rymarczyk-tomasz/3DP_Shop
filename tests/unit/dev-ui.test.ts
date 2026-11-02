import { describe, expect, it } from "vitest";
import { isDevUiEnabled } from "@/lib/dev-ui";

describe("isDevUiEnabled", () => {
  it("is on in development", () => {
    expect(isDevUiEnabled({ NODE_ENV: "development" })).toBe(true);
  });

  it("is off in production by default", () => {
    expect(isDevUiEnabled({ NODE_ENV: "production" })).toBe(false);
  });

  it("is on for end-to-end runs only with the explicit flag", () => {
    expect(isDevUiEnabled({ NODE_ENV: "production", E2E_DEV_UI: "1" })).toBe(true);
    expect(isDevUiEnabled({ NODE_ENV: "production", E2E_DEV_UI: "0" })).toBe(false);
  });
});
