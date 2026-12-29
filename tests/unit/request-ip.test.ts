import { describe, expect, it } from "vitest";
import { clientIpFrom } from "@/lib/request-ip";

describe("clientIpFrom", () => {
  it("takes the address the proxy appended, not the ones the client sent", () => {
    expect(clientIpFrom(new Headers({ "x-forwarded-for": "1.1.1.1, 203.0.113.7" }))).toBe(
      "203.0.113.7",
    );
  });

  it("reads no header but X-Forwarded-For", () => {
    expect(clientIpFrom(new Headers({ "x-real-ip": "203.0.113.8" }))).toBeNull();
    expect(
      clientIpFrom(
        new Headers({
          "x-real-ip": "1.1.1.1",
          forwarded: "for=1.1.1.1",
          "x-forwarded-for": "203.0.113.7",
        }),
      ),
    ).toBe("203.0.113.7");
  });

  it("gives an address one spelling", () => {
    expect(clientIpFrom(new Headers({ "x-forwarded-for": "::ffff:203.0.113.7" }))).toBe(
      "203.0.113.7",
    );
    expect(clientIpFrom(new Headers({ "x-forwarded-for": "2001:db8::1" }))).toBe("2001:db8::1");
  });

  it.each(["", "unknown", "203.0.113.7:4000", "1.1.1.1,", "a".repeat(5000)])(
    "refuses what is not an address: %.20j",
    (value) => {
      expect(clientIpFrom(new Headers({ "x-forwarded-for": value }))).toBeNull();
    },
  );

  it("returns null without proxy headers", () => {
    expect(clientIpFrom(new Headers())).toBeNull();
  });
});
