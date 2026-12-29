import { afterEach, describe, expect, it, vi } from "vitest";
import { companyRegister } from "@/lib/company-lookup/registry";
import { findMockCompany } from "@/lib/integrations/mock/company-lookup";
import { findCompanyInVatRegister } from "@/lib/integrations/vat-register";
import { parseRegisterAddress } from "@/lib/integrations/vat-register/parse-address";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("parseRegisterAddress", () => {
  it.each([
    ["TAKA 191/369, 15-360 MIEJSCOWOŚĆ", "TAKA 191/369", "15-360", "MIEJSCOWOŚĆ"],
    ["DŁUGA 5, LOK. 7, 00-238 WARSZAWA", "DŁUGA 5, LOK. 7", "00-238", "WARSZAWA"],
    ["NOWA WIEŚ 12, 34-120  BIELSKO-BIAŁA ", "NOWA WIEŚ 12", "34-120", "BIELSKO-BIAŁA"],
  ])("splits %s", (line, street, postalCode, city) => {
    expect(parseRegisterAddress(line)).toEqual({ street, postalCode, city });
  });

  it.each([null, "", "WARSZAWA", "DŁUGA 5 WARSZAWA", `${"A".repeat(101)}, 00-001 WARSZAWA`])(
    "leaves %s to the customer",
    (line) => {
      expect(parseRegisterAddress(line)).toBeNull();
    },
  );
});

describe("findCompanyInVatRegister", () => {
  const answer = (subject: unknown) =>
    vi.fn<typeof fetch>(async () =>
      Response.json({ result: { subject, requestId: "x", requestDateTime: "y" } }),
    );
  const subject = {
    name: "FIRMA TESTOWA",
    nip: "1234563218",
    statusVat: "Czynny",
    pesel: "00000000000",
    accountNumbers: ["12345678901234567890123456"],
    residenceAddress: null,
    workingAddress: "TESTOWA 1, 00-001 WARSZAWA",
  };

  it("asks the new address of the register and returns only the name and the address", async () => {
    const fetchFn = answer(subject);
    vi.stubGlobal("fetch", fetchFn);
    expect(await findCompanyInVatRegister("1234563218")).toEqual({
      companyName: "FIRMA TESTOWA",
      address: { street: "TESTOWA 1", postalCode: "00-001", city: "WARSZAWA" },
    });
    expect(String(fetchFn.mock.calls[0]![0])).toMatch(
      /^https:\/\/wykazpodatnikowvat\.mf\.gov\.pl\/api\/search\/nip\/1234563218\?date=\d{4}-\d{2}-\d{2}$/,
    );
  });

  it("never cuts a name the form would not take", async () => {
    vi.stubGlobal("fetch", answer({ ...subject, name: "A".repeat(201) }));
    const found = await findCompanyInVatRegister("1234563218");
    expect(found).toMatchObject({ companyName: null, address: { city: "WARSZAWA" } });
  });

  it("tells an unknown NIP from a register that does not answer", async () => {
    vi.stubGlobal("fetch", answer(null));
    expect(await findCompanyInVatRegister("1234563218")).toBeNull();
    vi.stubGlobal("fetch", async () => Response.json({ code: "WL-191" }, { status: 429 }));
    await expect(findCompanyInVatRegister("1234563218")).rejects.toThrow("HTTP 429");
    vi.stubGlobal("fetch", async () => Response.json({}));
    await expect(findCompanyInVatRegister("1234563218")).rejects.toThrow();
  });
});

describe("companyRegister", () => {
  it("is the mock only where mocks are allowed", () => {
    const chosen = (COMPANY_LOOKUP_PROVIDER: string, NODE_ENV: string) =>
      companyRegister({ COMPANY_LOOKUP_PROVIDER, NODE_ENV });
    expect(chosen("", "development")).toBe(findMockCompany);
    expect(chosen("mock", "development")).toBe(findMockCompany);
    expect(chosen("vat-register", "development")).toBe(findCompanyInVatRegister);
    expect(chosen("mock", "production")).toBe(findCompanyInVatRegister);
    expect(chosen("", "production")).toBe(findCompanyInVatRegister);
  });
});
