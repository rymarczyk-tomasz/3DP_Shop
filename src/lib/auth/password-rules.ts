// Shared by the forms and the server (docs/SECURITY.md, section 2).
export const passwordMinLength = 10;
export const passwordMaxLength = 128;

export function isPasswordLengthValid(password: string): boolean {
  return password.length >= passwordMinLength && password.length <= passwordMaxLength;
}
