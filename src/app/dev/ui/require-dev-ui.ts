import { notFound } from "next/navigation";
import { connection } from "next/server";
import { isDevUiEnabled } from "@/lib/dev-ui";

// Checked per request, so a preview page is never prerendered as a 404 or as visible.
export async function requireDevUi(): Promise<void> {
  await connection();
  if (!isDevUiEnabled()) notFound();
}
