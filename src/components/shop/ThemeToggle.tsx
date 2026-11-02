"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { iconButtonStyles } from "@/components/ui/IconButton";
import { uiContent } from "@/content/pl/ui";

// The server does not know the theme, so CSS picks the icon and the accessible name.
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <button
      type="button"
      className={iconButtonStyles()}
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <Moon aria-hidden className="size-5 dark:hidden" />
      <Sun aria-hidden className="hidden size-5 dark:block" />
      <span className="sr-only dark:hidden">{uiContent.enableDarkTheme}</span>
      <span className="sr-only hidden dark:inline">{uiContent.enableLightTheme}</span>
    </button>
  );
}
