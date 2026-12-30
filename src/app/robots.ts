import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { absoluteUrl } from "@/lib/seo/site";

export default async function robots(): Promise<MetadataRoute.Robots> {
  // Per request, because the build does not know the address of the shop.
  await connection();

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/konto",
        "/koszyk",
        "/kasa",
        "/zamowienie",
        "/newsletter/",
        "/opinie/",
        "/api",
      ],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
