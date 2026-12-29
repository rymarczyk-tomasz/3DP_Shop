import type { SettingsFormInput } from "@/lib/validation/settings-form";

// What the browser sends for the form of /admin/ustawienia, valid unless a test changes it.

export const companyInput = {
  name: "Firma Testowa sp. z o.o.",
  nip: "123-456-32-18",
  regon: "123456785",
  address: { street: "Fikcyjna 7", postalCode: "00-001", city: "Warszawa" },
};

export const emptyCompany = {
  name: "",
  nip: "",
  regon: "",
  address: { street: "", postalCode: "", city: "" },
};

export const producerInput = {
  name: "Producent Testowy",
  address: { street: "Fikcyjna 9", postalCode: "00-002", city: "Warszawa" },
  email: "producent@example.com",
};

export const emptyProducer = {
  name: "",
  address: { street: "", postalCode: "", city: "" },
  email: "",
};

export const settingsInput = (changes: Partial<SettingsFormInput> = {}): SettingsFormInput => ({
  company: companyInput,
  contactEmail: "kontakt@example.com",
  contactPhone: "600 100 200",
  infoBarText: "",
  producer: emptyProducer,
  allegro: { score: "4,98", count: "128" },
  notificationEmails: "biuro@example.com",
  newOrderEmails: true,
  ...changes,
});

export const richText = (...paragraphs: string[]) => ({
  type: "doc" as const,
  content: paragraphs.map((text) => ({
    type: "paragraph" as const,
    content: [{ type: "text" as const, text }],
  })),
});
