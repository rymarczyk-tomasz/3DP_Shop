import { MessagePage } from "@/components/shop/MessagePage";
import { SimpleLayout } from "@/components/shop/SimpleLayout";
import { ButtonLink } from "@/components/ui/Button";
import { errorPages } from "@/content/pl/errors";

const { notFound } = errorPages;

export const metadata = { title: notFound.metaTitle };

// Outside the shop layout: an order link that does not work and the panel for a customer. Next.js
// sends this file with every page, so it stays small and reads nothing.
export default function NotFoundPage() {
  return (
    <SimpleLayout>
      <MessagePage code={notFound.code} title={notFound.title} text={notFound.text}>
        <ButtonLink href="/">{notFound.home}</ButtonLink>
      </MessagePage>
    </SimpleLayout>
  );
}
