import type { Metadata } from "next";
import { connection } from "next/server";
import { AllegroLink } from "@/components/shop/AllegroLink";
import { ContentPage } from "@/components/shop/ContentPage";
import { TextLink, textLinkStyles } from "@/components/ui/TextLink";
import { contactContent, customOrderContent, legalPages } from "@/content/pl/legal";
import { orderLinkContent } from "@/content/pl/order-link";
import { getShopDetails } from "@/lib/catalog/cached";
import { hasContact } from "@/lib/settings/shop-details";
import { legalPageMetadata } from "@/lib/seo/metadata";

const content = legalPages.contact;

// Without a way to reach the shop there is nothing to find here yet.
export async function generateMetadata(): Promise<Metadata> {
  // The build has no database.
  await connection();
  const { contact } = await getShopDetails();
  return legalPageMetadata(content, { noindex: !hasContact(contact) });
}

export default function ContactPage() {
  return (
    <ContentPage content={content}>
      <div>
        <p className="text-muted">{contactContent.aboutOrder}</p>
        <TextLink href={orderLinkContent.path}>{orderLinkContent.linkLabel}</TextLink>
      </div>
      <div>
        <p className="text-muted">{contactContent.aboutProject}</p>
        <TextLink href={customOrderContent.path}>{customOrderContent.title}</TextLink>
      </div>
      <AllegroLink className={textLinkStyles()} />
    </ContentPage>
  );
}
