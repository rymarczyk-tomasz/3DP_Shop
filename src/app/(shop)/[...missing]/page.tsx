import { notFound } from "next/navigation";
import { connection } from "next/server";
import { missingPageMetadata } from "@/lib/seo/metadata";

export const metadata = missingPageMetadata;

// Every address without a page of its own. The 404 then has the menu of the shop, and it renders on
// request, so an address under /konto or /admin gets the nonce of its policy (src/proxy.ts).
export default async function MissingPage() {
  await connection();
  notFound();
}
