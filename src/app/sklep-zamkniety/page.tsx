import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { FocusedLayout } from "@/components/shop/FocusedLayout";
import { PageHeading } from "@/components/ui/Heading";
import { Logo } from "@/components/ui/Logo";
import { textLinkStyles } from "@/components/ui/TextLink";
import { closedShopContent as content } from "@/content/pl/closed-shop";
import { getShopDetails } from "@/lib/catalog/cached";
import { privatePageMetadata } from "@/lib/seo/metadata";
import { fetchMaintenance } from "@/lib/settings/maintenance";
import { closedShopHeader } from "@/lib/shop-closed";

export const metadata = privatePageMetadata(content.metaTitle);

// What src/proxy.ts shows at every address of a closed shop. No links: they would all lead here.
export default async function ClosedShopPage() {
  // Per request: the build does not know whether the shop is open, and the page needs its nonce.
  if (!(await headers()).has(closedShopHeader)) notFound();
  const [{ contact }, message] = await Promise.all([
    getShopDetails(),
    // The page has a text without the database too.
    fetchMaintenance().then(
      (maintenance) => maintenance.message,
      () => null,
    ),
  ]);

  return (
    <FocusedLayout
      header={
        <header className="border-b border-border pt-safe">
          <div className="page-shell py-2">
            <Logo className="h-12 lg:h-16" />
          </div>
        </header>
      }
      className=""
    >
      <div className="page-shell max-w-3xl space-y-4 py-12 md:py-20">
        <PageHeading>{content.title}</PageHeading>
        <p className="wrap-anywhere whitespace-pre-line text-muted">{message ?? content.text}</p>
        {contact.email && (
          <p>
            {content.contact}{" "}
            <a href={`mailto:${contact.email}`} className={textLinkStyles()}>
              {contact.email}
            </a>
          </p>
        )}
      </div>
    </FocusedLayout>
  );
}
