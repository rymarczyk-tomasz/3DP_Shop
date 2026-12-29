import { isFileKey } from "@/lib/media/file-key";

const prefix = "/media/";

export const mediaUrl = (key: string) => `${prefix}${key}`;

// The key behind an address of the shop's own storage, or null for any other address.
export function mediaKeyOf(url: string): string | null {
  const key = url.startsWith(prefix) ? url.slice(prefix.length) : "";
  return isFileKey(key) ? key : null;
}
