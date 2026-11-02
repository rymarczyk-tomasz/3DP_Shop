const placeholderPassword = "zmien_to_haslo";
const minimumProductionPasswordLength = 12;

type AdminEnv = {
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  NODE_ENV?: string;
};

// The errors never quote the values, so the password cannot reach a log.
export function readAdminCredentials(env: AdminEnv): { email: string; password: string } {
  const email = env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD must be set");
  }

  if (env.NODE_ENV === "production") {
    if (password === placeholderPassword) {
      throw new Error("ADMIN_PASSWORD still has the value from .env.example");
    }
    if (password.length < minimumProductionPasswordLength) {
      throw new Error(`ADMIN_PASSWORD needs ${minimumProductionPasswordLength} characters or more`);
    }
  }

  return { email, password };
}
