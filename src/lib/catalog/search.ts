const maxSearchTerms = 8;

export function splitSearchTerms(query: string): string[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return [...new Set(terms)].slice(0, maxSearchTerms);
}

export function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, "\\$&");
}
