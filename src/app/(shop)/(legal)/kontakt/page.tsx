import type { Metadata } from "next";
import { connection } from "next/server";
import { AllegroLink } from "@/components/shop/AllegroLink";
import { ContentPage } from "@/components/shop/ContentPage";
import { textLinkStyles } from "@/components/ui/TextLink";
import { legalPages } from "@/content/pl/legal";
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
      <AllegroLink className={textLinkStyles()} />
    </ContentPage>
  );
}
