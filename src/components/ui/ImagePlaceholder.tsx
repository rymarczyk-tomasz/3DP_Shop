import { cn } from "@/lib/cn";

// Colours come from tokens, so a missing photo fits both themes.
export function ImagePlaceholder({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      data-image-placeholder
      className={cn("flex items-center justify-center bg-surface-2 text-subtle", className)}
    >
      <svg
        viewBox="230 280 340 240"
        fill="none"
        stroke="currentColor"
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-2/5 max-w-40"
      >
        <rect x="250" y="300" width="110" height="200" rx="20" />
        <path d="M360 340h60v-40" />
        <rect x="440" y="300" width="110" height="200" rx="20" />
      </svg>
    </span>
  );
}
