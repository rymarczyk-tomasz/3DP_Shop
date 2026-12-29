// Limits of an uploaded photo, shared by the panel and the server.
// 10 MB is also what Next.js passes through proxy.ts; a longer body would arrive cut.
export const maxUploadBytes = 10 * 1024 * 1024;
export const maxUploadMegapixels = 50;
// Longer side of the stored photo. next/image makes the smaller sizes.
export const maxStoredSide = 2400;

export type MediaRejection = "file_too_large" | "unsupported_type" | "too_many_pixels" | "broken";
