import { auth } from "@/lib/auth";
import { grantAdminRole } from "@/lib/auth/roles";
import { db } from "@/lib/db";
import {
  cookiesFrom,
  mergeCookies,
  openLink,
  requestHeaders,
  signIn,
  signUp,
  totpFromUri,
  type captureAuthEmails,
} from "./auth";

const password = "Admin-password-long-1";
let counter = 0;

// Accounts for the admin suites. Every suite passes its own e-mail domain, so its cleanup never
// meets the accounts of another one.
export function adminAccounts(domain: string, sent: () => ReturnType<typeof captureAuthEmails>) {
  async function newUser() {
    const email = `user.${++counter}.${Date.now()}@${domain}`;
    await signUp(email, password);
    await openLink(sent().verify.find((mail) => mail.to === email)!.url);
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    return { email, userId: user.id };
  }

  async function signedInCustomer() {
    const user = await newUser();
    const { cookie } = await signIn(user.email, password);
    return { ...user, cookie };
  }

  async function signedInAdmin({ twoFactor }: { twoFactor: boolean }) {
    const user = await newUser();
    await grantAdminRole(user.userId);
    let { cookie } = await signIn(user.email, password);
    let totpUri = "";
    if (twoFactor) {
      const enabled = await auth.api.enableTwoFactor({
        body: { password },
        headers: requestHeaders({ cookie }),
      });
      if (enabled.method !== "totp") throw new Error("Expected a TOTP setup");
      totpUri = enabled.totpURI;
      const { headers } = await auth.api.verifyTOTP({
        body: { code: totpFromUri(enabled.totpURI) },
        headers: requestHeaders({ cookie }),
        returnHeaders: true,
      });
      cookie = mergeCookies(cookie, cookiesFrom(headers));
    }
    return { ...user, cookie, password, totpUri };
  }

  return { signedInCustomer, signedInAdmin };
}
