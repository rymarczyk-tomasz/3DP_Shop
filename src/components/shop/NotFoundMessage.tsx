import { ButtonLink } from "@/components/ui/Button";
import { errorPages } from "@/content/pl/errors";
import { MessagePage } from "./MessagePage";

const { notFound } = errorPages;

// The 404 outside the shop layout, without the search and the categories.
export function NotFoundMessage() {
  return (
    <MessagePage code={notFound.code} title={notFound.title} text={notFound.text}>
      <ButtonLink href="/">{notFound.home}</ButtonLink>
    </MessagePage>
  );
}
