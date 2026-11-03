// E-mail clients ignore CSS variables, so e-mails use the light theme values from
// design/tokens.css directly. tests/unit/email.test.ts keeps them in step with the tokens.
export const emailTheme = {
  bg: "#f3f4f6",
  surface: "#ffffff",
  border: "#e2e5ea",
  text: "#14171c",
  muted: "#565d67",
  accent: "#3b9bff",
  onAccent: "#0b0d10",
  accentText: "#0a5fbf",
} as const;

export const emailFonts = {
  body: "Barlow, Arial, Helvetica, sans-serif",
  display: "'Barlow Condensed', 'Arial Narrow', Arial, sans-serif",
};
