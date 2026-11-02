import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { twoFactor } from "better-auth/plugins/two-factor";
import { db } from "./db";

// Stage 8 adds the routes, Google login, e-mail verification and the session limits.
export const auth = betterAuth({
  appName: "3DP",
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: { enabled: true },
  user: {
    additionalFields: {
      phone: { type: "string", required: false, input: false },
      role: { type: "string", required: false, defaultValue: "CUSTOMER", input: false },
      marketingConsent: { type: "boolean", required: false, defaultValue: false, input: false },
      deletedAt: { type: "date", required: false, input: false },
    },
  },
  plugins: [twoFactor()],
});
