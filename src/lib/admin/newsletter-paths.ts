import { adminPaths } from "@/content/pl/admin";

// Never the search phrase: it is a part of an e-mail address.
export const newsletterHref = (page = 1) =>
  page > 1 ? `${adminPaths.newsletter}?strona=${page}` : adminPaths.newsletter;
