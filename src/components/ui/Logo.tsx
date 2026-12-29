import Image from "next/image";
import { uiContent } from "@/content/pl/ui";
import { cn } from "@/lib/cn";

const width = 276;
const height = 135;

// Both versions stay in the HTML and CSS picks one, so the logo never flashes on load. Paper is
// always light.
export function Logo({ className }: { className?: string }) {
  return (
    <>
      <Image
        src="/brand/logo-3dp-ciemne.svg"
        alt={uiContent.logoAlt}
        width={width}
        height={height}
        loading="eager"
        className={cn("w-auto dark:not-print:hidden", className)}
      />
      <Image
        src="/brand/logo-3dp-jasne.svg"
        alt={uiContent.logoAlt}
        width={width}
        height={height}
        loading="eager"
        className={cn("hidden w-auto dark:not-print:block", className)}
      />
    </>
  );
}
