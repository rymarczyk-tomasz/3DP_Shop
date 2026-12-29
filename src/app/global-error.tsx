"use client";

import { FailurePage, type FailurePageProps } from "@/components/shop/FailurePage";
import { errorPages } from "@/content/pl/errors";
import { siteName } from "@/lib/seo/site";
import "./globals.css";

// Replaces the root layout when that fails, so it brings its own <html> and uses the system font.
export default function GlobalError(props: FailurePageProps) {
  return (
    <html lang="pl">
      <body>
        <title>{`${errorPages.failure.title} | ${siteName}`}</title>
        <main>
          <FailurePage {...props} />
        </main>
      </body>
    </html>
  );
}
