import { describe, expect, it } from "vitest";
import nextConfig, { adminSources } from "../../next.config";

describe("admin response headers", () => {
  it("covers the panel and its API", () => {
    expect(adminSources).toEqual(["/admin", "/admin/:path*", "/api/admin/:path*"]);
  });

  it("keeps every admin response out of search indexes and shared caches", async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    for (const source of adminSources) {
      const rule = rules.find((candidate) => candidate.source === source);
      expect(rule, source).toBeDefined();
      expect(rule?.headers).toEqual(
        expect.arrayContaining([
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "no-store" },
        ]),
      );
    }
  });
});
