import { runAdminRoute } from "@/lib/admin/route";
import { noStore, refuse } from "@/lib/route-response";
import { db } from "@/lib/db";
import { getStorage, storageContentType } from "@/lib/storage";

export const runtime = "nodejs";

const route = {
  name: "inquiry-photo",
  path: "/api/admin/inquiries/photos",
  limit: { limit: 600, windowMs: 15 * 60 * 1000 },
};

// GET /api/admin/inquiries/photos/<id>: a photo sent by a customer, for the panel only. /media does
// not know its folder.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  return runAdminRoute(route, request, async () => {
    const { id } = await params;
    // Without its inquiry the photo is on its way out.
    const photo = await db.requestAttachment.findFirst({
      where: { id, requestId: { not: null } },
      select: { key: true },
    });
    const data = photo && (await (await getStorage()).get(photo.key));
    if (!data) return refuse("not_found", 404);
    return new Response(data, {
      headers: {
        ...noStore,
        "Content-Type": storageContentType,
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
