import { accountContent } from "@/content/pl/account";
import type { AccountActionResult } from "@/lib/types/account";

const { errors } = accountContent;

// Runs an account action. The message of a refusal or a lost connection, or null after success.
export async function accountActionError(
  call: () => Promise<AccountActionResult>,
): Promise<string | null> {
  try {
    const result = await call();
    return result.ok ? null : errors[result.error];
  } catch {
    return errors.server_error;
  }
}
