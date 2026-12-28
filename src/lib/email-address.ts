// Catches a typing mistake before the form is sent; the server has its own check.
export function isEmailAddress(text: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);
}
