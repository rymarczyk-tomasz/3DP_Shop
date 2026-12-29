import type { ReactNode } from "react";
import { LabelHeading } from "@/components/ui/Heading";
import { compactLinkStyles } from "@/components/ui/TextLink";

// Building blocks of a details card: an order (screen 21), a return request, a customer, an inquiry.

export function DetailsCard({
  title,
  subtitle,
  badge,
  children,
}: {
  title: string;
  subtitle: string;
  badge: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className="flex min-w-0 flex-col gap-5 rounded-card bg-surface p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">{title}</h1>
          <p className="text-muted">{subtitle}</p>
        </div>
        {badge}
      </header>
      {children}
    </article>
  );
}

export function Tile({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-option bg-admin-bg p-4 wrap-anywhere">
      <h2 className="text-[13px] font-semibold text-muted">{heading}</h2>
      <div className="mt-1 text-muted">{children}</div>
    </section>
  );
}

// Writes or calls right from the panel.
export function ContactLinks({
  email,
  phone,
  noPhone,
}: {
  email: string;
  phone: string | null;
  noPhone?: string;
}) {
  return (
    <>
      <a href={`mailto:${email}`} className={compactLinkStyles()}>
        <span className="min-w-0">{email}</span>
      </a>
      <br />
      {phone ? (
        <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className={compactLinkStyles()}>
          {phone}
        </a>
      ) : (
        noPhone
      )}
    </>
  );
}

// What someone wrote, with its line breaks.
export function Letter({ heading, text, note }: { heading: string; text: string; note?: string }) {
  return (
    <section className="space-y-2">
      <LabelHeading>{heading}</LabelHeading>
      <p className="wrap-anywhere whitespace-pre-line">{text}</p>
      {note && <p className="text-[13px] text-muted">{note}</p>}
    </section>
  );
}

export function Strong({ children }: { children: ReactNode }) {
  return <p className="font-semibold text-text">{children}</p>;
}
