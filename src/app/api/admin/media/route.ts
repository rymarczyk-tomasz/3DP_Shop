import { z } from "zod";
import { runAdminRoute } from "@/lib/admin/route";
import { noStore, refuse } from "@/lib/route-response";
import { maxUploadBytes, type MediaRejection } from "@/lib/media/limits";
import { storeImage } from "@/lib/media/media-files";
import { ImageRejectedError } from "@/lib/media/process-image";
import { publicMediaFolders } from "@/lib/storage";

export const runtime = "nodejs";

const folderSchema = z.enum(publicMediaFolders);

const route = {
  name: "media-upload",
  path: "/api/admin/media",
  limit: { limit: 120, windowMs: 15 * 60 * 1000 },
};

const rejectionStatus: Record<MediaRejection, number> = {
  file_too_large: 413,
  unsupported_type: 415,
  too_many_pixels: 422,
  broken: 422,
};

// POST /api/admin/media?folder=products: one photo as the raw body. A Route Handler and not a
// Server Action, because an action takes 1 MB. The answer is the address for the form; a photo
// whose form is never saved goes away after a day (src/lib/media/media-files.ts).
export async function POST(request: Request): Promise<Response> {
  return runAdminRoute(route, request, async (actor) => {
    const folder = folderSchema.safeParse(new URL(request.url).searchParams.get("folder"));
    if (!folder.success) return refuse("invalid_input", 400);
    // Before the body is read. Next.js cuts a longer one, which would look like a broken photo.
    if (Number(request.headers.get("content-length")) > maxUploadBytes) {
      return refuse("file_too_large", rejectionStatus.file_too_large);
    }
    const bytes = new Uint8Array(await request.arrayBuffer());
    try {
      const media = await storeImage(bytes, folder.data, actor);
      return Response.json(media, { status: 201, headers: noStore });
    } catch (error) {
      if (!(error instanceof ImageRejectedError)) throw error;
      return refuse(error.reason, rejectionStatus[error.reason]);
    }
  });
}
