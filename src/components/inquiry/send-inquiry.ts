import { inquiryContent } from "@/content/pl/inquiries";
import type { InquiryFailure, InquiryRefusal } from "@/lib/types/inquiries";
import type { InquiryInput } from "@/lib/validation/inquiries";

export type SentInquiry = { ok: true; number: number } | ({ ok: false } & InquiryRefusal);

const isKnownFailure = (error: unknown): error is InquiryFailure =>
  typeof error === "string" && Object.hasOwn(inquiryContent.errors, error);

// Sends the form to /api/inquiries, the answers and the photos in one request.
export async function sendInquiry(
  values: InquiryInput,
  photos: readonly File[],
): Promise<SentInquiry> {
  const body = new FormData();
  // As JSON: a multipart text field would change the line breaks, and with them the length.
  body.append("data", JSON.stringify(values));
  for (const photo of photos) body.append("photos", photo);
  try {
    const response = await fetch("/api/inquiries", { method: "POST", body });
    const answer = (await response.json()) as {
      number?: unknown;
      error?: unknown;
      photo?: unknown;
    };
    if (response.ok && typeof answer.number === "number") {
      return { ok: true, number: answer.number };
    }
    return {
      ok: false,
      error: isKnownFailure(answer.error) ? answer.error : "server_error",
      photo: typeof answer.photo === "number" ? answer.photo : undefined,
    };
  } catch {
    return { ok: false, error: "server_error" };
  }
}
