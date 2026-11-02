type Env = Record<string, string | undefined>;

export function isDevUiEnabled(env: Env = process.env): boolean {
  return env.NODE_ENV === "development" || env.E2E_DEV_UI === "1";
}
