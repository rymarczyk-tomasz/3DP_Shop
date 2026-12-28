const maxSlugLength = 80;

// "Uchwyt na pistolet + 2 magazynki" → "uchwyt-na-pistolet-2-magazynki". Empty when the text has
// no letters or digits.
export function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    // The one Polish letter that is not a base letter with an accent.
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/\p{Mark}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (slug.length <= maxSlugLength) return slug;
  // Cut between two words.
  const cut = slug.slice(0, maxSlugLength + 1);
  return cut.slice(0, cut.lastIndexOf("-") > 0 ? cut.lastIndexOf("-") : maxSlugLength);
}
