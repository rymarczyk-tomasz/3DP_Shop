// The Google button shows only with both keys set (docs/GOOGLE-LOGIN.md).
export function isGoogleSignInEnabled(env: Record<string, string | undefined> = process.env) {
  return Boolean(env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim());
}
