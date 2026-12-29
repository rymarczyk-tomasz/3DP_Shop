import { headers } from "next/headers";
import { AdminActionError } from "@/lib/admin/action";
import { auth } from "@/lib/auth";
import { purposeHmac } from "@/lib/crypto";
import { consumeRateLimit } from "@/lib/rate-limit";
import type { SettingsActionRefusal } from "@/lib/types/admin-settings";
import type { Confirmation } from "@/lib/validation/settings-form";

const minute = 60 * 1000;

// The limit of every action that calls confirmAdmin(). Better Auth locks an account after wrong
// codes only while signing in, so inside a session this is what stops the guessing.
export const confirmationLimit = {
  key: "confirm",
  rule: { limit: 5, windowMs: 15 * minute },
};

const passes = (check: Promise<unknown>) =>
  check.then(
    () => true,
    () => false,
  );

// The signed-in admin proves again who they are. In a session both checks only answer: neither
// makes a session nor changes one. A code counts once, so one read over the shoulder is useless.
export async function confirmAdmin(
  adminId: string,
  { password, code }: Confirmation,
): Promise<void> {
  const requestHeaders = await headers();
  const passwordOk = await passes(
    auth.api.verifyPassword({ body: { password }, headers: requestHeaders }),
  );
  const codeOk = await passes(auth.api.verifyTOTP({ body: { code }, headers: requestHeaders }));
  const confirmed =
    passwordOk &&
    codeOk &&
    (
      await consumeRateLimit(`admin:used-code:${purposeHmac("used-code", `${adminId}:${code}`)}`, {
        limit: 1,
        windowMs: 5 * minute,
      })
    ).allowed;
  if (!confirmed) throw new AdminActionError<SettingsActionRefusal>("not_confirmed");
}
