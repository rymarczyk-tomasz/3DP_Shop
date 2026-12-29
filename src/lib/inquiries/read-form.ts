import { maxInquiryPhotos, maxInquiryPhotosBytes } from "@/lib/inquiries/limits";
import type { InquiryFailure } from "@/lib/types/inquiries";
import { inquirySchema, type InquiryData } from "@/lib/validation/inquiries";

// The names of the fields and the frame around the photos.
const maxBodyBytes = maxInquiryPhotosBytes + 64 * 1024;
const maxDataLength = 32 * 1024;
// Room for a few photos too many, which get an answer of their own.
const maxParts = 20;
// A phone on a slow network needs about two minutes for the largest form.
export const uploadDeadlineMs = 3 * 60 * 1000;

export type InquiryForm = { data: InquiryData; photos: File[] };

// The body, but never more of it than allowed: the length in the header is only a claim. After the
// deadline what has come is the whole body, which then cannot be read as a form.
async function readCapped(
  request: Request,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(request.headers.get("content-length")) > maxBytes) return null;
  const chunks: Uint8Array[] = [];
  let length = 0;
  const reader = request.body?.getReader();
  const deadline = setTimeout(() => void reader?.cancel().catch(() => {}), uploadDeadlineMs);
  try {
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    clearTimeout(deadline);
  }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

// Counted before the form is parsed: thousands of tiny fields would take far more memory than they
// have bytes.
function hasFewParts(body: Uint8Array<ArrayBuffer>, contentType: string): boolean {
  const boundary = /boundary="?([^";]+)/i.exec(contentType)?.[1];
  if (!boundary) return false;
  const bytes = Buffer.from(body.buffer);
  const separator = `--${boundary}`;
  let parts = 0;
  for (let at = bytes.indexOf(separator); at !== -1; at = bytes.indexOf(separator, at + 1)) {
    parts += 1;
    if (parts > maxParts) return false;
  }
  return true;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// multipart/form-data with the answers as JSON in "data" and the files in "photos". The content of
// the files is checked later, by processImage().
export async function readInquiryForm(request: Request): Promise<InquiryForm | InquiryFailure> {
  const body = await readCapped(request, maxBodyBytes);
  if (!body) return "photos_too_large";
  const contentType = request.headers.get("content-type") ?? "";
  if (!hasFewParts(body, contentType)) return "invalid_input";
  const form = await new Response(body, { headers: { "Content-Type": contentType } })
    .formData()
    .catch(() => null);

  const text = form?.get("data");
  const isShort = typeof text === "string" && text.length <= maxDataLength;
  const parsed = inquirySchema.safeParse(isShort ? parseJson(text) : null);
  if (!form || !parsed.success) return "invalid_input";

  const entries = form.getAll("photos");
  const photos = entries.filter((entry) => entry instanceof File);
  if (photos.length !== entries.length) return "invalid_input";
  if (photos.length > maxInquiryPhotos) return "too_many_photos";
  const bytes = photos.reduce((sum, { size }) => sum + size, 0);
  if (bytes > maxInquiryPhotosBytes) return "photos_too_large";
  return { data: parsed.data, photos };
}
