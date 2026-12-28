import { maxUploadBytes } from "@/lib/media/limits";
import type { UploadedMedia, UploadFailure } from "@/lib/types/media";
import { productFormContent } from "@/content/pl/product-form";

const { uploadErrors } = productFormContent.photos;

type UploadResult = { ok: true; media: UploadedMedia } | { ok: false; error: UploadFailure };

const isKnownFailure = (error: unknown): error is UploadFailure =>
  typeof error === "string" && Object.hasOwn(uploadErrors, error);

// Sends one photo to /api/admin/media.
export async function uploadPhoto(file: File): Promise<UploadResult> {
  if (file.size > maxUploadBytes) return { ok: false, error: "file_too_large" };
  try {
    const response = await fetch("/api/admin/media?folder=products", {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: file,
    });
    if (response.ok) return { ok: true, media: (await response.json()) as UploadedMedia };
    if (response.status === 401 || response.status === 403) {
      return { ok: false, error: "unauthorized" };
    }
    const { error } = (await response.json()) as { error?: unknown };
    return { ok: false, error: isKnownFailure(error) ? error : "server_error" };
  } catch {
    return { ok: false, error: "server_error" };
  }
}
