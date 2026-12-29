// Only these pages are ever measured. Everything else, such as the cart, the checkout, an order,
// the account, signing in and the panel, stays out, because its address can hold a token or say
// what a person bought (docs/SECURITY.md). A new page is not measured until it is added here.
// Plain addresses: this file is in the browser code of every page, so it imports no content.
const exactPaths = new Set([
  "/",
  "/sklep",
  "/szukaj",
  "/na-zamowienie",
  "/regulamin",
  "/polityka-prywatnosci",
  "/polityka-cookies",
  "/zwroty",
  "/dostawa-i-platnosci",
  "/kontakt",
]);
const prefixes = ["/kategoria/", "/produkt/"];

export function isMeasuredPath(pathname: string): boolean {
  return exactPaths.has(pathname) || prefixes.some((prefix) => pathname.startsWith(prefix));
}

const campaignParameter = /^utm_(source|medium|campaign|term|content)$/;

// The address as analytics may see it: no search phrase and no other parameter than the campaign.
export function measuredAddress(url: URL): string {
  const kept = [...url.searchParams].filter(([name]) => campaignParameter.test(name));
  const query = new URLSearchParams(kept).toString();
  return `${url.origin}${url.pathname}${query && `?${query}`}`;
}
