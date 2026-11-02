import { ContentPage } from "@/components/shop/ContentPage";
import { legalPages } from "@/content/pl/legal";
import { buildPageMetadata } from "@/lib/seo/metadata";

const content = legalPages.returns;

// noindex until stage 14 replaces the template with the final text.
export const metadata = buildPageMetadata({
  title: content.metaTitle,
  description: content.metaDescription,
  path: content.path,
  noindex: true,
});

export default function ReturnsPage() {
  return <ContentPage content={content} />;
}
