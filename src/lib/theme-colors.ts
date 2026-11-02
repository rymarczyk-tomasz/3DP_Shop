// Browser chrome colours. The theme-color meta tag cannot read CSS variables, so these copy
// --token-bg from design/tokens.css, and tests/unit/theme-colors.test.ts keeps them in sync.
export const themeColors = {
  light: "#f3f4f6",
  dark: "#0e1013",
} as const;
