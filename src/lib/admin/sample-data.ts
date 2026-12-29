import {
  allegroRating,
  bankTransferDetails,
  categories,
  discountCodes,
  products,
  shippingSender,
} from "../../../prisma/seed-data";
import type { AllegroRating } from "@/lib/catalog/settings";
import type { BankTransferDetails } from "@/lib/payments/bank-transfer";
import type { ShippingSender } from "@/lib/shipping/settings";

// What of the shop still is the sample data of the seed. Development and staging start with it, and
// a customer must never meet it. Compared with the seed itself, so whatever the owner has rewritten
// is theirs, also under the same SKU.

const digits = (text: string) => text.replace(/\D/g, "");

export const isSampleProduct = ({ sku, description }: { sku: string; description: string }) =>
  products.some((sample) => sample.sku === sku && sample.description === description);

export const isSampleAccount = ({ accountNumber }: BankTransferDetails) =>
  digits(accountNumber) === digits(bankTransferDetails.accountNumber);

export const isSampleSender = ({ company, street }: ShippingSender) =>
  company === shippingSender.company && street === shippingSender.street;

export const isSampleRating = ({ score, count }: AllegroRating) =>
  score === allegroRating.score && count === allegroRating.count;

// The answers that say themselves that they are only an example.
export const sampleAnswers = categories
  .flatMap(({ faqs }) => faqs.map(({ answer }) => answer))
  .filter((answer) => answer.startsWith("Przykładowa odpowiedź"));

export const sampleCodes = discountCodes.map(({ code }) => code);
