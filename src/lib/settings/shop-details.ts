import { z } from "zod";
import { isValidNip } from "@/lib/validation/checkout";

// What the shop says about itself, entered in /admin/ustawienia. No database access. A missing
// value hides its place in the shop and in the e-mails; customers never see a placeholder.

export const companyDetailsKey = "companyDetails";

export const companyDetailsSchema = z.object({
  name: z.string().trim().min(2),
  nip: z.string().refine(isValidNip),
  regon: z.string().min(9).nullable(),
  street: z.string().trim().min(2),
  postalCode: z.string().regex(/^\d{2}-\d{3}$/),
  city: z.string().trim().min(2),
});

export type CompanyDetails = z.infer<typeof companyDetailsSchema>;

export const contactDetailsKey = "contactDetails";

export const contactDetailsSchema = z.object({
  email: z.email().nullable(),
  // Nine digits, as phoneSchema leaves them.
  phone: z
    .string()
    .regex(/^\d{9}$/)
    .nullable(),
});

export type ContactDetails = z.infer<typeof contactDetailsSchema>;

// Who makes the products (GPSR), confirmed by the owner. Never taken from the company details by
// itself. A product page shows it only when it is there.
export const producerDetailsKey = "producerDetails";

export const producerDetailsSchema = companyDetailsSchema
  .pick({ name: true, street: true, postalCode: true, city: true })
  .extend({ email: z.email() });

export type ProducerDetails = z.infer<typeof producerDetailsSchema>;

export const hasContact = ({ email, phone }: ContactDetails) => email !== null || phone !== null;

// Replaces the last part of the bar above the header.
export const infoBarTextKey = "infoBarText";
export const infoBarTextSchema = z.string().trim().min(1);

// Who gets the shop's own e-mails. Without it: ADMIN_NOTIFY_EMAIL.
export const notificationEmailsKey = "notificationEmails";
export const notificationEmailsSchema = z.array(z.email()).min(1);

// The e-mail to the owner about every new order. On until the owner switches it off.
export const newOrderEmailsKey = "newOrderEmails";
export const newOrderEmailsSchema = z.boolean();

export type ShopDetails = {
  company: CompanyDetails | null;
  contact: ContactDetails;
  infoBarText: string | null;
  producer: ProducerDetails | null;
};

const regonWeights: Record<number, number[]> = {
  9: [8, 9, 2, 3, 4, 5, 6, 7],
  14: [2, 4, 8, 5, 0, 9, 7, 3, 6, 1, 2, 4, 8],
};

// Nine or fourteen digits, the last one a weighted checksum modulo 11 (ten counts as zero).
export function isValidRegon(regon: string): boolean {
  const weights = /^\d+$/.test(regon) ? regonWeights[regon.length] : undefined;
  if (!weights) return false;
  const sum = weights.reduce((total, weight, index) => total + weight * Number(regon[index]), 0);
  return (sum % 11) % 10 === Number(regon.at(-1));
}

// The e-mail address and the phone, whichever there are.
export function contactLinks({ email, phone }: ContactDetails): { href: string; label: string }[] {
  return [
    ...(email ? [{ href: `mailto:${email}`, label: email }] : []),
    ...(phone ? [{ href: `tel:+48${phone}`, label: formatPhone(phone) }] : []),
  ];
}

// "600 100 200".
export const formatPhone = (digits: string) => digits.replace(/(\d{3})(?=\d)/g, "$1 ");
