import { NotFoundMessage } from "@/components/shop/NotFoundMessage";
import { SimpleLayout } from "@/components/shop/SimpleLayout";
import { errorPages } from "@/content/pl/errors";

export const metadata = { title: errorPages.notFound.metaTitle };

// For pages without a layout of their own. Next.js sends this file with every page, so it stays
// small and reads nothing.
export default function NotFoundPage() {
  return (
    <SimpleLayout>
      <NotFoundMessage />
    </SimpleLayout>
  );
}
