// Where a link in a description may lead: a page of the shop, another site or an e-mail address.
// Everything else, "javascript:" and "data:" above all, is dropped.
export function isAllowedHref(href: string): boolean {
  if (href.length > 2000 || /[\s\\\p{Cc}]/u.test(href)) return false;
  if (href.startsWith("/")) return !href.startsWith("//");
  if (!/^(https?:\/\/|mailto:)/i.test(href)) return false;
  return URL.canParse(href);
}

// What the owner types: "example.com/page" means "https://example.com/page". Null when it cannot
// be a link.
export function normalizeHref(text: string): string | null {
  const href = text.trim();
  if (isAllowedHref(href)) return href;
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(href)) return null;
  return isAllowedHref(`https://${href}`) ? `https://${href}` : null;
}
