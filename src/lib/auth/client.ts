"use client";

import { twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// Browser side of Better Auth. Same origin, so no baseURL: the requests go to /api/auth.
export const authClient = createAuthClient({
  plugins: [
    twoFactorClient({
      // A full page load: the 2FA page reads the short-lived 2FA cookie on the server.
      onTwoFactorRedirect() {
        window.location.replace("/logowanie/weryfikacja");
      },
    }),
  ],
});
