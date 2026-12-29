import { runAfterResponse } from "@/lib/after-response";
import { hmacSha256 } from "@/lib/crypto";
import { createInquiry } from "@/lib/inquiries/inquiries";
import { notifyAboutInquiry } from "@/lib/inquiries/notify";
import { readInquiryForm } from "@/lib/inquiries/read-form";
import { maxUploadBytes } from "@/lib/media/limits";
import { ImageRejectedError, processImage, type ProcessedImage } from "@/lib/media/process-image";
import { consumeRateLimit, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import { isSameOrigin } from "@/lib/same-origin";
import type { InquiryFailure, InquiryRefusal } from "@/lib/types/inquiries";

export const runtime = "nodejs";

const hour = 60 * 60 * 1000;
const perIp: RateLimitRule = { limit: 10, windowMs: hour };
// For everyone together: a flood from many addresses fills neither the disk nor the inbox.
const perShop: RateLimitRule = { limit: 60, windowMs: hour };

// Each request holds up to 25 MB in memory while its photos are read.
const maxAtOnce = 4;
let running = 0;

const statuses: Record<InquiryFailure, number> = {
  invalid_input: 400,
  forbidden: 403,
  file_too_large: 413,
  photos_too_large: 413,
  unsupported_type: 415,
  too_many_photos: 422,
  too_many_pixels: 422,
  broken: 422,
  rate_limited: 429,
  server_error: 500,
  busy: 503,
};

const noStore = { "Cache-Control": "no-store" };

const refuse = (error: InquiryFailure, photo?: number) =>
  Response.json({ error, photo } satisfies InquiryRefusal, {
    status: statuses[error],
    headers: noStore,
  });

async function receive(request: Request): Promise<Response> {
  const form = await readInquiryForm(request);
  if (typeof form === "string") return refuse(form);
  // Counted only for a complete form, so nonsense cannot close the form for everyone.
  if (!(await consumeRateLimit("inquiries:shop", perShop)).allowed) return refuse("rate_limited");

  // Every photo is read before anything is saved.
  const images: ProcessedImage[] = [];
  for (const [index, photo] of form.photos.entries()) {
    if (photo.size > maxUploadBytes) return refuse("file_too_large", index);
    try {
      images.push(await processImage(new Uint8Array(await photo.arrayBuffer())));
    } catch (error) {
      if (!(error instanceof ImageRejectedError)) throw error;
      return refuse(error.reason, index);
    }
  }

  const inquiry = await createInquiry(form.data, images);
  await runAfterResponse(async () => {
    await notifyAboutInquiry(inquiry);
  });
  return Response.json({ number: inquiry.number }, { status: 201, headers: noStore });
}

// POST /api/inquiries: the form of /na-zamowienie with its photos in one request, so an abandoned
// form leaves nothing behind. A Route Handler, because a Server Action takes 1 MB. Anyone can call
// it: the limits come first, then the size, then the content.
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return refuse("forbidden");
  try {
    const ip = clientIpFrom(request.headers) ?? "unknown";
    const { allowed } = await consumeRateLimit(`inquiries:ip:${hmacSha256(ip)}`, perIp);
    if (!allowed) return refuse("rate_limited");
    if (running >= maxAtOnce) return refuse("busy");
    running += 1;
    try {
      return await receive(request);
    } finally {
      running -= 1;
    }
  } catch (error) {
    // Never the message: it may quote what the customer wrote.
    console.error("[inquiry] not saved", error instanceof Error ? error.name : "unknown");
    return refuse("server_error");
  }
}
