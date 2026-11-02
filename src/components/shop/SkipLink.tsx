import { buttonStyles } from "@/components/ui/Button";
import { layoutContent } from "@/content/pl/layout";

export const mainContentId = "content";

export function SkipLink() {
  return (
    <a
      href={`#${mainContentId}`}
      className={buttonStyles({
        className:
          "sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-2 focus-visible:left-2 focus-visible:z-50",
      })}
    >
      {layoutContent.skipLink}
    </a>
  );
}
