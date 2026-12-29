import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { textLinkStyles } from "@/components/ui/TextLink";
import { checkoutContent } from "@/content/pl/checkout";
import { contactLinks, type ContactDetails } from "@/lib/settings/shop-details";

const { closed: content } = checkoutContent;

// Instead of the form when no delivery or no payment can be used now. The cart stays.
export function CheckoutClosed({ contact }: { contact: ContactDetails }) {
  const links = contactLinks(contact);
  return (
    <Card className="max-w-3xl space-y-4">
      <p role="status">{content.text}</p>
      {links.length > 0 && (
        <div>
          <p className="text-muted">{content.contact}</p>
          <ul>
            {links.map(({ href, label }) => (
              <li key={href}>
                <a href={href} className={textLinkStyles("wrap-anywhere")}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ButtonLink href="/koszyk" variant="secondary">
        {content.back}
      </ButtonLink>
    </Card>
  );
}
