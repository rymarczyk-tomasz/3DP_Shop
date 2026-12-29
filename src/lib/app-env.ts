type Env = Record<string, string | undefined>;

export type AppEnv = "staging" | "production";

// Which server this is. NODE_ENV is "production" on both of them, so it cannot tell. null on a
// developer's machine and in tests.
export function readAppEnv(env: Env = process.env): AppEnv | null {
  const value = env.APP_ENV?.trim();
  return value === "staging" || value === "production" ? value : null;
}
