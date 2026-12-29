import { InquiryForm } from "@/components/inquiry/InquiryForm";
import { AllegroLink } from "@/components/shop/AllegroLink";
import { ContentPage } from "@/components/shop/ContentPage";
import { textLinkStyles } from "@/components/ui/TextLink";
import { customOrderContent } from "@/content/pl/legal";
import { buildPageMetadata } from "@/lib/seo/metadata";

export const metadata = buildPageMetadata({
  title: customOrderContent.metaTitle,
  description: customOrderContent.metaDescription,
  path: customOrderContent.path,
});

export default function CustomOrderPage() {
  return (
    <ContentPage content={customOrderContent}>
      <InquiryForm />
      <AllegroLink className={textLinkStyles()} />
    </ContentPage>
  );
}
