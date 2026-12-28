import type { NextConfig } from "next";

export const adminSources = ["/admin", "/admin/:path*", "/api/admin/:path*"];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Keeps the title and canonical in <head> on pages rendered at request time (docs/SEO.md).
  htmlLimitedBots: /.*/,
  images: { formats: ["image/avif", "image/webp"] },
  // Development only: lets a phone on the local network load the dev server (README).
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  async headers() {
    return [
      // The admin panel and its API never reach a search index or a shared cache
      // (docs/SECURITY.md, section 6): orders and customers must not be stored anywhere.
      ...adminSources.map((source) => ({
        source,
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "no-store" },
        ],
      })),
      {
        // The access token is in the path: never pass it on as a referrer, never index it.
        source: "/zamowienie/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      // A one-time token is in the query string.
      ...["/konto/usun", "/admin/ustawienia/email/potwierdz"].map((source) => ({
        source,
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      })),
    ];
  },
};

export default nextConfig;
