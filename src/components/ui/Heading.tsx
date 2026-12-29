import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const pageSizes = {
  // Pages of the shop and of the customer's account.
  shop: "md:text-5xl md:leading-none",
  // Pages of the admin panel.
  panel: "md:text-[44px]",
  // Inside a form card: signing in, resetting a password, setting up 2FA.
  form: "md:text-[40px]",
};

type PageHeadingProps = ComponentProps<"h1"> & { size?: keyof typeof pageSizes };

// The h1 of a page (docs/DESIGN.md, section 3).
export function PageHeading({ size = "shop", className, ...props }: PageHeadingProps) {
  return (
    <h1
      className={cn("font-display text-[32px] leading-tight uppercase", pageSizes[size], className)}
      {...props}
    />
  );
}

const sectionSizes = {
  // The title of a card.
  card: "",
  // A section straight on the page, below the main content.
  page: "md:text-4xl",
  // The large sections of the home page.
  home: "md:text-[44px] md:leading-none",
};

type SectionHeadingProps = ComponentProps<"h2"> & { size?: keyof typeof sectionSizes };

// The h2 of a card or a section, in the display font.
export function SectionHeading({ size = "card", className, ...props }: SectionHeadingProps) {
  return (
    <h2
      className={cn(
        "font-display text-[28px] leading-tight uppercase",
        sectionSizes[size],
        className,
      )}
      {...props}
    />
  );
}

type LabelHeadingProps = ComponentProps<"h2"> & { as?: "h2" | "h3" };

// A small muted heading over a list or a group of details.
export function LabelHeading({ as: Heading = "h2", className, ...props }: LabelHeadingProps) {
  return (
    <Heading
      className={cn("text-[13px] font-semibold tracking-widest text-muted uppercase", className)}
      {...props}
    />
  );
}
