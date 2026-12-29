import type { ReactNode } from "react";
import { PageHeading } from "@/components/ui/Heading";

type MessagePageProps = {
  // "404" or "500", over the title.
  code: string;
  title: string;
  text: string;
  // What to do next: buttons, links, the search.
  children: ReactNode;
};

// A page with one message instead of the content, such as a missing page or a failure.
export function MessagePage({ code, title, text, children }: MessagePageProps) {
  return (
    <div className="page-shell max-w-3xl space-y-4 py-12 md:py-20">
      <p aria-hidden className="font-display text-7xl text-accent-text md:text-8xl">
        {code}
      </p>
      <PageHeading>{title}</PageHeading>
      <p className="text-muted">{text}</p>
      {children}
    </div>
  );
}
