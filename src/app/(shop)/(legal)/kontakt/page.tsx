import { ContentPage } from "@/components/shop/ContentPage";
import { legalPages } from "@/content/pl/legal";
import { legalPageMetadata } from "@/lib/seo/metadata";

const content = legalPages.contact;

export const metadata = legalPageMetadata(content);

export default function ContactPage() {
  return <ContentPage content={content} />;
}
