import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

import { toLaunchChecklist, type LaunchState } from "@/lib/admin/launch-checklist";
import {
  isSampleAccount,
  isSampleProduct,
  isSampleRating,
  isSampleSender,
  sampleAnswers,
} from "@/lib/admin/sample-data";
import { launchItemIds } from "@/lib/types/launch-checklist";
import {
  allegroRating,
  bankTransferDetails,
  products,
  shippingSender,
} from "../../prisma/seed-data";

const allDone = Object.fromEntries(launchItemIds.map((id) => [id, true])) as LaunchState;
const checklist = (changes: Partial<LaunchState>) => toLaunchChecklist({ ...allDone, ...changes });
const named = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ id: `p${index}`, name: `Produkt ${index}` }));

describe("toLaunchChecklist", () => {
  it("disappears when everything required is done, whatever the optional items say", () => {
    expect(checklist({})).toBeNull();
    expect(checklist({ photos: [] })).toBeNull();
    expect(checklist({ invoices: false, sampleCodes: false })).toBeNull();
  });

  it("lists what is left with its place, the optional items last and not counted", () => {
    const required = launchItemIds.length - 2;
    expect(checklist({ invoices: false, terms: false, sender: false })).toEqual({
      done: required - 2,
      total: required,
      open: [
        { id: "terms", href: "/admin/ustawienia/dokumenty/regulamin", optional: false },
        { id: "sender", href: "/admin/wysylka/nadawca", optional: false },
        { id: "invoices", href: "/admin/wysylka", optional: true },
      ],
    });
  });

  it("names the first products and leads straight to the only one", () => {
    expect(checklist({ photos: named(7) })?.open).toEqual([
      {
        id: "photos",
        href: "/admin/produkty",
        optional: false,
        products: { total: 7, rows: named(5) },
      },
    ]);
    expect(checklist({ safety: named(1) })?.open[0]).toMatchObject({ href: "/admin/produkty/p0" });
  });
});

describe("sample data", () => {
  it("is recognised as the seed left it", () => {
    expect(products.every(isSampleProduct)).toBe(true);
    expect(isSampleAccount(bankTransferDetails)).toBe(true);
    expect(isSampleSender(shippingSender)).toBe(true);
    expect(isSampleRating(allegroRating)).toBe(true);
    expect(sampleAnswers).toHaveLength(2);
  });

  it("is the owner's once they have changed it", () => {
    expect(isSampleProduct({ ...products[0]!, description: "Mój opis." })).toBe(false);
    expect(
      isSampleAccount({ ...bankTransferDetails, accountNumber: "83101010230000261395100000" }),
    ).toBe(false);
    expect(isSampleSender({ ...shippingSender, street: "Fikcyjna 7" })).toBe(false);
    expect(isSampleRating({ ...allegroRating, count: 129 })).toBe(false);
  });
});
