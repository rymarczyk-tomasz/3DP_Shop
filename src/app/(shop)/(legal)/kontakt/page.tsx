import { AllegroLink } from "@/components/shop/AllegroLink";
import { ContentPage } from "@/components/shop/ContentPage";
import { textLinkStyles } from "@/components/ui/TextLink";
import { legalPages } from "@/content/pl/legal";
import { legalPageMetadata } from "@/lib/seo/metadata";

const content = legalPages.contact;

export const metadata = legalPageMetadata(content);

export default function ContactPage() {
  return (
    <ContentPage content={content}>
      <AllegroLink className={textLinkStyles()} />
    </ContentPage>
  );
}
