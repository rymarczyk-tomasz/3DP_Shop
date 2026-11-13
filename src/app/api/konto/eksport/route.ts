import { authorizeUser, consumeAccountLimit } from "@/lib/account/guard";
import { accountContent } from "@/content/pl/account";
import { buildAccountExport } from "@/lib/account/export";

const perHour = { limit: 5, windowMs: 60 * 60 * 1000 };

// GET /api/konto/eksport: the signed-in customer's own data only, never cached.
export async function GET(request: Request): Promise<Response> {
  const user = await authorizeUser(request.headers);
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!(await consumeAccountLimit("export", user.id, perHour))) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }
  const data = await buildAccountExport(user.id);
  const date = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="${accountContent.settings.export.fileName(date)}"`,
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}
