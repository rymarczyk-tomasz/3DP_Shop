"use client";

import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import { useEffect, type ReactNode } from "react";
import { themeColors } from "@/lib/theme-colors";

// The theme-color meta tags follow the system theme, so a manual choice has to overwrite them.
function ThemeColorSync() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (resolvedTheme !== "light" && resolvedTheme !== "dark") return;
    const color = themeColors[resolvedTheme];
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
      meta.content = color;
    });
  }, [resolvedTheme]);

  return null;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      // Its own script never runs: the root layout has one the strict policy allows
      // (src/lib/theme-script.ts).
      scriptProps={{ type: "text/plain" }}
    >
      <ThemeColorSync />
      {children}
    </NextThemesProvider>
  );
}
