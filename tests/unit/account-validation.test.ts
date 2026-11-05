import { describe, expect, it } from "vitest";
import {
  addressInputSchema,
  companyInputSchema,
  pickupPointInputSchema,
  profileInputSchema,
} from "@/lib/validation/account";

const address = { street: "ul. Prosta 1", postalCode: "00-001", city: "Warszawa" };

describe("addressInputSchema", () => {
  it("stores empty optional fields as null and normalises the phone", () => {
    const parsed = addressInputSchema.parse({
      label: "  ",
      name: " Jan Kowalski ",
      phone: "+48 600 100 200",
      address,
    });
    expect(parsed).toEqual({
      label: null,
      name: "Jan Kowalski",
      phone: "600100200",
      address,
      isDefault: false,
    });
    expect(
      addressInputSchema.parse({ label: "Dom", name: "Jan K", phone: "", address }).phone,
    ).toBe(null);
  });

  it("rejects a bad postal code, a short name and a long label", () => {
    expect(
      addressInputSchema.safeParse({
        label: "",
        name: "Jan Kowalski",
        phone: "",
        address: { ...address, postalCode: "00001" },
      }).success,
    ).toBe(false);
    expect(addressInputSchema.safeParse({ label: "", name: "J", phone: "", address }).success).toBe(
      false,
    );
    expect(
      addressInputSchema.safeParse({ label: "x".repeat(41), name: "Jan K", phone: "", address })
        .success,
    ).toBe(false);
  });
});

describe("parsing twice", () => {
  it("accepts its own output, which the forms send to the server", () => {
    const once = addressInputSchema.parse({ label: "", name: "Jan K", phone: "", address });
    expect(addressInputSchema.parse(once)).toEqual(once);
    const profile = profileInputSchema.parse({ name: "Jan Kowalski", phone: "" });
    expect(profileInputSchema.parse(profile)).toEqual(profile);
    const company = companyInputSchema.parse({ nip: "5261040828", companyName: "F1", address });
    expect(companyInputSchema.parse(company)).toEqual(company);
  });
});

describe("companyInputSchema", () => {
  it("accepts a NIP with a prefix and separators and checks the checksum", () => {
    expect(
      companyInputSchema.parse({ nip: "PL 526-104-08-28", companyName: "Firma", address }).nip,
    ).toBe("5261040828");
    expect(
      companyInputSchema.safeParse({ nip: "5261040829", companyName: "Firma", address }).success,
    ).toBe(false);
  });
});

describe("pickupPointInputSchema", () => {
  it("takes only locker points with a plain id", () => {
    expect(
      pickupPointInputSchema.safeParse({ carrier: "INPOST_LOCKER", pointId: "WAW01M" }).success,
    ).toBe(true);
    expect(pickupPointInputSchema.safeParse({ carrier: "DPD", pointId: "WAW01M" }).success).toBe(
      false,
    );
    expect(
      pickupPointInputSchema.safeParse({ carrier: "INPOST_LOCKER", pointId: "x'; --" }).success,
    ).toBe(false);
  });
});

describe("profileInputSchema", () => {
  it("allows clearing the phone", () => {
    expect(profileInputSchema.parse({ name: "Jan Kowalski", phone: "" })).toEqual({
      name: "Jan Kowalski",
      phone: null,
    });
  });
});
