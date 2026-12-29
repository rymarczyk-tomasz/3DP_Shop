import { describe, expect, it } from "vitest";
import { legalPages } from "@/content/pl/legal";
import {
  hasPlaceholder,
  legalKindOf,
  legalKinds,
  legalSlug,
  legalTemplates,
  nextVersion,
  publicSections,
  type TemplateFacts,
} from "@/lib/legal/documents";
import { formatPhone, isValidRegon } from "@/lib/settings/shop-details";
import {
  bankAccountFormSchema,
  legalFormSchema,
  settingsFormSchema,
} from "@/lib/validation/settings-form";
import {
  companyInput,
  emptyCompany,
  emptyProducer,
  producerInput,
  richText,
  settingsInput,
} from "../helpers/settings-form";

const pathsOf = (input: unknown) =>
  settingsFormSchema.safeParse(input).error?.issues.map(({ path }) => path.join("."));

describe("settingsFormSchema", () => {
  it("reads what was typed in", () => {
    expect(settingsFormSchema.parse(settingsInput())).toEqual({
      company: { ...companyInput, nip: "1234563218" },
      contactEmail: "kontakt@example.com",
      contactPhone: "600100200",
      infoBarText: null,
      producer: null,
      allegro: { score: 4.98, count: 128 },
      notificationEmails: ["biuro@example.com"],
      newOrderEmails: true,
    });
  });

  it("takes empty fields for values that are not set", () => {
    expect(
      settingsFormSchema.parse({
        company: emptyCompany,
        contactEmail: " ",
        contactPhone: "",
        infoBarText: "",
        producer: emptyProducer,
        allegro: { score: "", count: "" },
        notificationEmails: "",
        newOrderEmails: false,
      }),
    ).toEqual({
      company: null,
      contactEmail: null,
      contactPhone: null,
      infoBarText: null,
      producer: null,
      allegro: null,
      notificationEmails: [],
      newOrderEmails: false,
    });
  });

  it("wants the whole company or none of it", () => {
    expect(pathsOf(settingsInput({ company: { ...emptyCompany, name: "Firma" } }))).toEqual([
      "company.nip",
      "company.address.street",
      "company.address.postalCode",
      "company.address.city",
    ]);
    expect(pathsOf(settingsInput({ company: { ...companyInput, nip: "1234563217" } }))).toEqual([
      "company.nip",
    ]);
    expect(pathsOf(settingsInput({ company: { ...companyInput, regon: "123456786" } }))).toEqual([
      "company.regon",
    ]);
    expect(pathsOf(settingsInput({ company: { ...companyInput, regon: "" } }))).toBeUndefined();
  });

  it("wants the whole producer or none of it", () => {
    expect(settingsFormSchema.parse(settingsInput({ producer: producerInput })).producer).toEqual(
      producerInput,
    );
    expect(
      pathsOf(settingsInput({ producer: { ...emptyProducer, email: "producent@example.com" } })),
    ).toEqual([
      "producer.name",
      "producer.address.street",
      "producer.address.postalCode",
      "producer.address.city",
    ]);
    expect(pathsOf(settingsInput({ producer: { ...producerInput, email: "" } }))).toEqual([
      "producer.email",
    ]);
  });

  it("wants both parts of the rating", () => {
    expect(pathsOf(settingsInput({ allegro: { score: "5", count: "" } }))).toEqual([
      "allegro.count",
    ]);
    expect(pathsOf(settingsInput({ allegro: { score: "", count: "3" } }))).toEqual([
      "allegro.score",
    ]);
    expect(pathsOf(settingsInput({ allegro: { score: "5,01", count: "3" } }))).toEqual([
      "allegro.score",
    ]);
  });

  it("reads a list of notification addresses", () => {
    const emails = (text: string) =>
      settingsFormSchema.safeParse(settingsInput({ notificationEmails: text })).data
        ?.notificationEmails;
    expect(emails("a@example.com\nB@example.com, a@example.com")).toEqual([
      "a@example.com",
      "b@example.com",
    ]);
    expect(emails("a@example.com nie-adres")).toBeUndefined();
    expect(
      emails(Array.from({ length: 6 }, (_, i) => `a${i}@example.com`).join(" ")),
    ).toBeUndefined();
    // Nothing that would add a header or another recipient to an e-mail.
    expect(emails('"x\r\nBcc: y@example.com"@example.com')).toBeUndefined();
  });
});

describe("other forms of the settings", () => {
  it("checks the account number, the password and the code", () => {
    const input = {
      recipient: "Firma",
      accountNumber: "61 1090 1014 0000 0712 1981 2874",
      bankName: "",
      password: "x",
      code: "123 456",
    };
    expect(bankAccountFormSchema.parse(input)).toEqual({
      recipient: "Firma",
      accountNumber: "61109010140000071219812874",
      bankName: null,
      password: "x",
      code: "123456",
    });
    for (const wrong of [
      { accountNumber: "61 1090 1014 0000 0712 1981 2875" },
      { recipient: "" },
      { password: "" },
      { code: "12345" },
      { code: "12345a" },
    ]) {
      expect(bankAccountFormSchema.safeParse({ ...input, ...wrong }).success).toBe(false);
    }
  });

  it("refuses an empty document", () => {
    expect(legalFormSchema.safeParse({ content: richText("  ") }).success).toBe(false);
    expect(legalFormSchema.safeParse({ content: richText("Tekst") }).success).toBe(true);
  });
});

describe("shop details", () => {
  it.each(["123456785", "12345678512347"])("accepts the REGON %s", (regon) => {
    expect(isValidRegon(regon)).toBe(true);
  });
  it.each(["123456784", "12345678512346", "12345678", "", "12345678a"])(
    "refuses the REGON %j",
    (regon) => {
      expect(isValidRegon(regon)).toBe(false);
    },
  );
  it("writes a phone number in groups", () => {
    expect(formatPhone("600100200")).toBe("600 100 200");
  });
});

describe("legal templates", () => {
  const nothing: TemplateFacts = {
    company: null,
    contact: { email: null, phone: null },
    freeShippingThresholdGross: null,
    analytics: null,
  };
  const everything: TemplateFacts = {
    company: {
      name: "Firma $& Testowa",
      nip: "1234563218",
      regon: null,
      street: "Fikcyjna 7",
      postalCode: "00-001",
      city: "Warszawa",
    },
    contact: { email: "kontakt@example.com", phone: "600100200" },
    freeShippingThresholdGross: 20000,
    analytics: "Google Analytics",
  };
  const pages = Object.values(legalPages);
  const textOf = (page: (typeof pages)[number], facts: TemplateFacts) =>
    publicSections(page.sections, facts)
      .flatMap(({ heading, paragraphs }) => [heading, ...paragraphs])
      .join("\n");

  it.each(pages.map((page) => [page.path, page] as const))(
    "never shows an empty place on %s",
    (_, page) => {
      for (const facts of [nothing, everything]) expect(textOf(page, facts)).not.toMatch(/[[\]]/);
    },
  );

  it("keeps the rest of a text whose places are empty", () => {
    const terms = textOf(legalPages.terms, nothing);
    expect(terms).not.toContain("Sprzedawca");
    expect(terms).toContain("Zamawiam i płacę");
    expect(textOf(legalPages.privacy, nothing)).toContain("prawo skargi do Prezesa UODO");
    expect(textOf(legalPages.returns, nothing)).toContain("w ciągu 14 dni od otrzymania paczki");
  });

  it("fills the places from the settings", () => {
    const terms = textOf(legalPages.terms, everything);
    expect(terms).toContain(
      "prowadzi Firma $& Testowa, Fikcyjna 7, 00-001 Warszawa, NIP 1234563218.",
    );
    expect(terms).not.toContain("REGON");
    expect(textOf(legalPages.contact, everything)).toContain("Telefon: 600 100 200");
    expect(textOf(legalPages.deliveryAndPayments, everything)).toMatch(/od 200,00\szł dostawa/);
  });

  it("speaks about analytics only when the shop has them", () => {
    const cookies = textOf(legalPages.cookies, nothing);
    expect(cookies).toContain("__Host-cart");
    expect(cookies).not.toContain("Analityczne");
    expect(cookies).not.toContain("__Host-consent");
    expect(textOf(legalPages.cookies, everything)).toContain("narzędzia Google Analytics");
  });

  it("knows an empty place from other brackets", () => {
    expect(hasPlaceholder("NIP [NIP]")).toBe(true);
    expect(hasPlaceholder("[TREŚĆ DO UZUPEŁNIENIA]")).toBe(true);
    expect(hasPlaceholder("[ADRES]\n")).toBe(true);
    for (const text of ["[ NIP ]", "[...]", "[…]", "[____]", "[]"]) {
      expect(hasPlaceholder(text)).toBe(true);
    }
    expect(hasPlaceholder("zgodnie z art. 27 [ustawy]")).toBe(false);
  });

  it("has an address in the panel for every document", () => {
    for (const kind of legalKinds) {
      expect(legalKindOf(legalSlug(kind))).toBe(kind);
      expect(legalTemplates[kind].path).toBe(`/${legalSlug(kind)}`);
    }
    expect(legalKindOf("kontakt")).toBeNull();
  });
});

describe("nextVersion", () => {
  it("is the day, with a number from the second version of that day", () => {
    expect(nextVersion("2027-01-15", ["2027-01-14"])).toBe("2027-01-15");
    expect(nextVersion("2027-01-15", ["2027-01-15"])).toBe("2027-01-15-2");
    expect(nextVersion("2027-01-15", ["2027-01-15-2", "2027-01-15"])).toBe("2027-01-15-3");
  });
});
