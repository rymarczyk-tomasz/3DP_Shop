import { MessagePage } from "@/components/shop/MessagePage";
import { ButtonLink } from "@/components/ui/Button";
import { adminPaths } from "@/content/pl/admin";
import { errorPages } from "@/content/pl/errors";

const { notFound } = errorPages;

export default function PanelNotFound() {
  return (
    <MessagePage code={notFound.code} title={notFound.title} text={notFound.panelText}>
      <ButtonLink href={adminPaths.dashboard}>{notFound.dashboard}</ButtonLink>
    </MessagePage>
  );
}
