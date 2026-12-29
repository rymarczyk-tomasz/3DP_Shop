import { getStorage, isFileKey, publicMediaFolders, storageContentType } from "@/lib/storage";

export const runtime = "nodejs";

// The name is random and the content never changes.
const cacheHeader = "public, max-age=31536000, immutable";

const notFound = () =>
  new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=60" } });

// GET /media/<folder>/<file>: photos of products and categories, public like the pages that show
// them. next/image reads them from here too, whichever driver keeps the files.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ folder: string; file: string }> },
): Promise<Response> {
  const { folder, file } = await params;
  const key = `${folder}/${file}`;
  if (!publicMediaFolders.some((name) => name === folder) || !isFileKey(key)) return notFound();

  try {
    const storage = await getStorage();
    const data = await storage.get(key);
    if (!data) return notFound();
    return new Response(data, {
      headers: {
        "Content-Type": storageContentType,
        "Cache-Control": cacheHeader,
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[media] read failed", error instanceof Error ? error.name : "unknown");
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
