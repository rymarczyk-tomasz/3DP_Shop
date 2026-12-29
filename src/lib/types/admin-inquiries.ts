import type { RequestStatus } from "@/generated/prisma/enums";

export type AdminInquiryRow = {
  number: number;
  // The beginning of the description, on one line.
  about: string;
  email: string;
  photos: number;
  status: RequestStatus;
  createdAt: Date;
};

export type AdminInquiryList = {
  inquiries: AdminInquiryRow[];
  page: number;
  totalPages: number;
  counts: Record<RequestStatus, number>;
};

export type AdminInquiryDetails = {
  id: string;
  number: number;
  status: RequestStatus;
  createdAt: Date;
  repliedAt: Date | null;
  email: string;
  phone: string | null;
  equipment: string | null;
  description: string;
  note: string | null;
  orderNumber: number | null;
  photos: { id: string; width: number; height: number }[];
};

export const inquiryActionRefusals = ["not_found", "order_not_found", "email_failed"] as const;

export type InquiryActionRefusal = (typeof inquiryActionRefusals)[number];
