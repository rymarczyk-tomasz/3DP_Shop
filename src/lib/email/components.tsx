import { Fragment, type CSSProperties, type ReactNode } from "react";
import { emailContent } from "@/content/pl/emails";
import { emailFonts, emailTheme as theme } from "@/lib/email/theme";

// Table-based building blocks that render the same in Gmail, Outlook and Apple Mail. Styles are
// inline because many clients drop <style> blocks.

type EmailLayoutProps = {
  preview: string;
  // Filled in by renderEmail() (src/lib/email/render.ts).
  contactEmail?: string | null;
  children: ReactNode;
};

export function EmailLayout({ preview, contactEmail = null, children }: EmailLayoutProps) {
  return (
    <html lang="pl">
      {/* An e-mail document, not a Next.js page, so next/head does not apply. */}
      {/* eslint-disable-next-line @next/next/no-head-element */}
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
      </head>
      <body style={{ margin: 0, padding: 0, backgroundColor: theme.bg }}>
        {/* The inbox preview line, hidden in the message itself. */}
        <div style={{ display: "none", maxHeight: 0, overflow: "hidden" }}>{preview}</div>
        <table
          role="presentation"
          width="100%"
          cellPadding={0}
          cellSpacing={0}
          style={{ backgroundColor: theme.bg }}
        >
          <tbody>
            <tr>
              <td align="center" style={{ padding: "24px 12px" }}>
                <table
                  role="presentation"
                  width="100%"
                  cellPadding={0}
                  cellSpacing={0}
                  style={{
                    maxWidth: 600,
                    backgroundColor: theme.surface,
                    borderRadius: 20,
                    fontFamily: emailFonts.body,
                    color: theme.text,
                    fontSize: 16,
                    lineHeight: 1.5,
                  }}
                >
                  <tbody>
                    <tr>
                      <td style={{ padding: "28px 28px 8px" }}>
                        <Text
                          style={{ fontFamily: emailFonts.display, fontSize: 28, fontWeight: 700 }}
                        >
                          {emailContent.brand}
                        </Text>
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: "0 28px 28px" }}>{children}</td>
                    </tr>
                    <tr>
                      <td
                        style={{
                          padding: "20px 28px 28px",
                          borderTop: `1px solid ${theme.border}`,
                          color: theme.muted,
                          fontSize: 13,
                        }}
                      >
                        <Text>{emailContent.contact(contactEmail)}</Text>
                        <Text>{emailContent.footer}</Text>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </body>
    </html>
  );
}

export function Heading({ children }: { children: ReactNode }) {
  return (
    <h1
      style={{
        margin: "8px 0 16px",
        fontFamily: emailFonts.display,
        fontSize: 26,
        fontWeight: 700,
        textTransform: "uppercase",
        lineHeight: 1.15,
      }}
    >
      {children}
    </h1>
  );
}

export function Subheading({ children }: { children: ReactNode }) {
  return (
    <h2
      style={{
        margin: "24px 0 8px",
        fontFamily: emailFonts.display,
        fontSize: 20,
        fontWeight: 700,
        textTransform: "uppercase",
      }}
    >
      {children}
    </h2>
  );
}

export function Text({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <p style={{ margin: "0 0 12px", ...style }}>{children}</p>;
}

// Plain text written by the admin. A blank line starts a new paragraph.
export function Paragraphs({ text }: { text: string }) {
  return text.split(/\n\s*\n/).map((paragraph, index) => (
    <Text key={index}>
      {paragraph.split("\n").map((line, lineIndex) => (
        <Fragment key={lineIndex}>
          {lineIndex > 0 && <br />}
          {line}
        </Fragment>
      ))}
    </Text>
  ));
}

export function Muted({ children }: { children: ReactNode }) {
  return <Text style={{ color: theme.muted, fontSize: 14 }}>{children}</Text>;
}

// A pill-shaped link, the e-mail version of ButtonLink.
export function EmailButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <table role="presentation" cellPadding={0} cellSpacing={0} style={{ margin: "20px 0 8px" }}>
      <tbody>
        <tr>
          <td style={{ backgroundColor: theme.accent, borderRadius: 999 }}>
            <a
              href={href}
              style={{
                display: "inline-block",
                padding: "14px 28px",
                color: theme.onAccent,
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              {children}
            </a>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

// An e-mail whose only point is one link. It ends in <EmailLayout>, as renderEmail() needs.
export function LinkEmail(props: {
  preview: string;
  heading: string;
  text: string;
  button: string;
  url: string;
  footer: string;
}) {
  return (
    <EmailLayout preview={props.preview}>
      <Heading>{props.heading}</Heading>
      <Text>{props.text}</Text>
      <EmailButton href={props.url}>{props.button}</EmailButton>
      <Muted>{props.footer}</Muted>
    </EmailLayout>
  );
}

export type EmailRow = { label: ReactNode; value: ReactNode; strong?: boolean };

// Label on the left, amount or value on the right.
export function Rows({ rows }: { rows: readonly EmailRow[] }) {
  return (
    <table role="presentation" width="100%" cellPadding={0} cellSpacing={0}>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index}>
            <td style={{ padding: "6px 0", fontWeight: row.strong ? 700 : 400 }}>{row.label}</td>
            <td
              align="right"
              style={{
                padding: "6px 0 6px 16px",
                fontWeight: row.strong ? 700 : 400,
                whiteSpace: "nowrap",
              }}
            >
              {row.value}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Divider() {
  return <hr style={{ border: 0, borderTop: `1px solid ${theme.border}`, margin: "16px 0" }} />;
}
