import { Role } from "@/generated/prisma/enums";
import { runAfterResponse } from "@/lib/after-response";
import { reportProblem } from "@/lib/alerts/store";
import { db } from "@/lib/db";
import { consumeRateLimit } from "@/lib/rate-limit";

// More failures than this within an hour, on all admin accounts together, and the owner is told.
// A mistyped password now and then is not worth an e-mail.
export const tolerated = { limit: 4, windowMs: 60 * 60 * 1000 };

export const adminSignInCounterKey = "alert:admin-sign-in";

// Codes of the two-factor plugin for a wrong code, not for an expired cookie or a missing field.
const wrongCode = new Set(["INVALID_CODE", "INVALID_BACKUP_CODE", "ACCOUNT_TEMPORARILY_LOCKED"]);

const secondFactorPaths = new Set(["/two-factor/verify-totp", "/two-factor/verify-backup-code"]);

// A wrong password of an admin account, or a wrong second factor, which only the panel asks for.
async function isAdminFailure(path: string, email: unknown, code: unknown): Promise<boolean> {
  if (secondFactorPaths.has(path)) return typeof code === "string" && wrongCode.has(code);
  if (path !== "/sign-in/email" || code !== "INVALID_EMAIL_OR_PASSWORD") return false;
  if (typeof email !== "string") return false;
  const admins = await db.user.count({
    where: { email: email.trim().toLowerCase(), role: Role.ADMIN },
  });
  return admins > 0;
}

// Counts failed sign-ins to the panel. After the response, so its time does not tell which address
// belongs to an admin. Nothing about the caller is kept.
export async function watchAdminSignIn(path: string, email: unknown, error: Error): Promise<void> {
  if (path !== "/sign-in/email" && !secondFactorPaths.has(path)) return;
  const { code } = ((error as Error & { body?: unknown }).body ?? {}) as { code?: unknown };
  await runAfterResponse(async () => {
    try {
      if (!(await isAdminFailure(path, email, code))) return;
      const { allowed } = await consumeRateLimit(adminSignInCounterKey, tolerated);
      if (!allowed) await reportProblem("admin_sign_in");
    } catch (failure) {
      console.error(
        "[alert] failed sign-in not counted",
        failure instanceof Error ? failure.name : "unknown",
      );
    }
  });
}
