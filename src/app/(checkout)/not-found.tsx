import { MessagePage } from "@/components/shop/MessagePage";
import { ButtonLink } from "@/components/ui/Button";
import { errorPages } from "@/content/pl/errors";
import { orderLinkContent } from "@/content/pl/order-link";

const { expired, path, linkLabel } = orderLinkContent;

// An order link that does not work. The layout of the checkout already has the header.
export default function OrderNotFound() {
  return (
    <MessagePage code={errorPages.notFound.code} title={expired.title} text={expired.text}>
      <div className="flex flex-wrap gap-3">
        <ButtonLink href={path}>{linkLabel}</ButtonLink>
        <ButtonLink href="/" variant="secondary">
          {errorPages.notFound.home}
        </ButtonLink>
      </div>
    </MessagePage>
  );
}
