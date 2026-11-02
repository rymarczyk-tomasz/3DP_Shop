import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Keeps the title and canonical in <head> on pages rendered at request time (docs/SEO.md).
  htmlLimitedBots: /.*/,
  images: { formats: ["image/avif", "image/webp"] },
  // Development only: lets a phone on the local network load the dev server (README).
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
};

export default nextConfig;
