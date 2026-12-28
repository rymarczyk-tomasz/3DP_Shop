import type { ReactNode } from "react";
import { Card } from "./Card";
import { SectionHeading } from "./Heading";

type SectionCardProps = {
  title: string;
  // Next to the title: a button or a switch.
  aside?: ReactNode;
  // The space between the title and the content.
  className?: string;
  children: ReactNode;
};

// One titled section of a page in its own card.
export function SectionCard({ title, aside, className = "space-y-4", children }: SectionCardProps) {
  const heading = <SectionHeading>{title}</SectionHeading>;
  return (
    <Card className={className}>
      {aside ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {heading}
          {aside}
        </div>
      ) : (
        heading
      )}
      {children}
    </Card>
  );
}
