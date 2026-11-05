import { describe, expect, it } from "vitest";
import { assertSafeE2eDatabase, e2eDatabaseUrl } from "../e2e/database-url";

describe("e2eDatabaseUrl", () => {
  it("derives the e2e database from DATABASE_URL and keeps an explicit one", () => {
    const derived = e2eDatabaseUrl({
      DATABASE_URL: "postgresql://shop:shop@localhost:5432/shop_3dp",
    });
    expect(new URL(derived).pathname).toBe("/shop_3dp_e2e");
    expect(
      e2eDatabaseUrl({
        DATABASE_URL: "postgresql://shop:shop@localhost:5432/shop_3dp",
        E2E_DATABASE_URL: "postgresql://shop:shop@127.0.0.1:5432/other_e2e",
      }),
    ).toBe("postgresql://shop:shop@127.0.0.1:5432/other_e2e");
  });
});

describe("assertSafeE2eDatabase", () => {
  it("refuses a database that is not a local _e2e one", () => {
    expect(() =>
      assertSafeE2eDatabase("postgresql://s:s@localhost:5432/shop_3dp_e2e"),
    ).not.toThrow();
    expect(() => assertSafeE2eDatabase("postgresql://s:s@localhost:5432/shop_3dp")).toThrow(/_e2e/);
    expect(() =>
      assertSafeE2eDatabase("postgresql://s:s@db.example.com:5432/shop_3dp_e2e"),
    ).toThrow(/localhost/);
  });
});
