import { authContent } from "@/content/pl/auth";

const { errors, signIn, twoFactor, newPassword } = authContent;

export type AuthClientError = { code?: string; status?: number; message?: string } | null;

// Better Auth error codes, and ours from src/lib/auth (RATE_LIMITED, PASSWORD_COMPROMISED,
// TERMS_REQUIRED, TERMS_CHANGED), as Polish messages. Anything unknown gets the generic one.
export function authErrorMessage(error: AuthClientError): string {
  switch (error?.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
    case "INVALID_EMAIL":
    case "INVALID_PASSWORD":
    case "USER_NOT_FOUND":
      return signIn.invalid;
    case "EMAIL_NOT_VERIFIED":
      return signIn.notVerified;
    case "RATE_LIMITED":
      return errors.rateLimited;
    case "TERMS_CHANGED":
      return errors.termsChanged;
    case "PASSWORD_COMPROMISED":
      return errors.compromisedPassword;
    case "PASSWORD_TOO_SHORT":
    case "PASSWORD_TOO_LONG":
      return errors.weakPassword;
    case "INVALID_TOKEN":
      return newPassword.invalidLink;
    case "INVALID_CODE":
    case "INVALID_TWO_FACTOR_CODE":
    case "INVALID_BACKUP_CODE":
      return twoFactor.invalid;
    case "INVALID_TWO_FACTOR_COOKIE":
      return twoFactor.expired;
  }
  if (error?.status === 429) return errors.rateLimited;
  if (error?.code?.includes("LOCKED") || error?.code?.includes("TOO_MANY")) return errors.locked;
  return errors.generic;
}
