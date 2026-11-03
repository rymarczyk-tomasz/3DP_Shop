type Env = Record<string, string | undefined>;

// The mocks run in development and tests. Local Playwright runs test a production build, so
// E2E_MOCK_PROVIDERS lets them in there too. A real server never sets it.
export function areMockProvidersAllowed(env: Env = process.env): boolean {
  return env.NODE_ENV !== "production" || env.E2E_MOCK_PROVIDERS === "1";
}

export function readMockSecret(env: Env = process.env): string {
  const secret = env.MOCK_PAYMENT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("MOCK_PAYMENT_SECRET must be set to at least 16 characters");
  }
  return secret;
}
