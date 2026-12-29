import type { MediaRejection } from "@/lib/media/limits";

// Why POST /api/inquiries refused.
export type InquiryFailure =
  | MediaRejection
  | "too_many_photos"
  | "photos_too_large"
  | "invalid_input"
  | "rate_limited"
  | "forbidden"
  | "busy"
  | "server_error";

// `photo` is the position of the refused photo, when it is about one.
export type InquiryRefusal = { error: InquiryFailure; photo?: number };
