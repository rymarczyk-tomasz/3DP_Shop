import type { NextConfig } from "next";
import { fallbackPolicy, securityHeaders } from "./src/lib/security/headers";

export const adminSources = ["/admin", "/admin/:path*", "/api/admin/:path*"];

const tokenPageHeaders = [
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  // Only the Docker image: `next start`, which the e2e tests use, does not support it.
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  poweredByHeader: false,
  // Keeps the title and canonical in <head> on pages rendered at request time (docs/SEO.md).
  htmlLimitedBots: /.*/,
  images: {
    formats: ["image/avif", "image/webp"],
    // Without the 2048 and 3840 of Next.js: stored photos have 2400 px at most and none fills a wide
    // screen, while four AVIF files of that size at once took 1.5 GB (docs/DEPLOYMENT.md).
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    // Without a limit Next.js would take half of the free disk of the server.
    maximumDiskCacheSize: 512 * 1024 * 1024,
  },
  // Development only: lets a phone on the local network load the dev server (README).
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  async headers() {
    return [
      // First, so a stricter value below replaces the one for every address.
      { source: "/:path*", headers: securityHeaders },
      { source: "/:folder(api|media|brand)/:path*", headers: [fallbackPolicy] },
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
        headers: tokenPageHeaders,
      },
      { source: "/newsletter/:purpose/:token", headers: tokenPageHeaders },
      { source: "/opinie/rezygnacja/:token", headers: tokenPageHeaders },
      {
        // The account deletion token is in the query string.
        source: "/konto/usun",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
};

export default nextConfig;
