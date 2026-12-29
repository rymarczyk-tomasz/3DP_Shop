import { maxInquiryPhotos, maxInquiryPhotosBytes } from "@/lib/inquiries/limits";
import type { InquiryFailure } from "@/lib/types/inquiries";
import { inquirySchema, type InquiryData } from "@/lib/validation/inquiries";

// The names of the fields and the frame around the photos.
const maxBodyBytes = maxInquiryPhotosBytes + 64 * 1024;

export type InquiryForm = { data: InquiryData; photos: File[] };

// The body, but never more of it than allowed: the length in the header is only a claim.
async function readCapped(
  request: Request,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(request.headers.get("content-length")) > maxBytes) return null;
  const chunks: Uint8Array[] = [];
  let length = 0;
  const reader = request.body?.getReader();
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
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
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
  const form = await new Response(body, {
    headers: { "Content-Type": request.headers.get("content-type") ?? "" },
  })
    .formData()
    .catch(() => null);

  const text = form?.get("data");
  const parsed = inquirySchema.safeParse(typeof text === "string" ? parseJson(text) : null);
  if (!form || !parsed.success) return "invalid_input";

  const entries = form.getAll("photos");
  const photos = entries.filter((entry) => entry instanceof File);
  if (photos.length !== entries.length) return "invalid_input";
  if (photos.length > maxInquiryPhotos) return "too_many_photos";
  return { data: parsed.data, photos };
}
