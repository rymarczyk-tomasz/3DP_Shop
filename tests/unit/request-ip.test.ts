import { describe, expect, it } from "vitest";
import { clientIpFrom } from "@/lib/request-ip";

describe("clientIpFrom", () => {
  it("takes the address the proxy appended, not the ones the client sent", () => {
    expect(clientIpFrom(new Headers({ "x-forwarded-for": "1.1.1.1, 203.0.113.7" }))).toBe(
      "203.0.113.7",
    );
  });

  it("falls back to X-Real-IP", () => {
    expect(clientIpFrom(new Headers({ "x-real-ip": "203.0.113.8" }))).toBe("203.0.113.8");
  });

  it("returns null without proxy headers", () => {
    expect(clientIpFrom(new Headers())).toBeNull();
  });
});
