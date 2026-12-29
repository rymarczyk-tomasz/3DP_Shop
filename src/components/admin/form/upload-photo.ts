import { maxUploadBytes } from "@/lib/media/limits";
import type { UploadedMedia, UploadFailure } from "@/lib/types/media";
import { adminFormContent } from "@/content/pl/admin-form";
import type { PublicMediaFolder } from "@/lib/storage";

const { errors } = adminFormContent.upload;

type UploadResult = { ok: true; media: UploadedMedia } | { ok: false; error: UploadFailure };

const isKnownFailure = (error: unknown): error is UploadFailure =>
  typeof error === "string" && Object.hasOwn(errors, error);

// Sends one photo to /api/admin/media.
export async function uploadPhoto(file: File, folder: PublicMediaFolder): Promise<UploadResult> {
  if (file.size > maxUploadBytes) return { ok: false, error: "file_too_large" };
  try {
    const response = await fetch(`/api/admin/media?folder=${folder}`, {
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
