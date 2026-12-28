import { ContentPage } from "@/components/shop/ContentPage";
import { legalPages } from "@/content/pl/legal";
import { legalPageMetadata } from "@/lib/seo/metadata";

const content = legalPages.returns;

export const metadata = legalPageMetadata(content);

export default function ReturnsPage() {
  return <ContentPage content={content} />;
}
