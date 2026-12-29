import { DetailsCard, Tile } from "@/components/admin/Details";
import { OrdersTable } from "@/components/admin/orders/OrdersTable";
import { Badge } from "@/components/ui/Badge";
import { LabelHeading } from "@/components/ui/Heading";
import { compactLinkStyles } from "@/components/ui/TextLink";
import { adminCustomersContent } from "@/content/pl/admin-customers";
import { formatDatePL, formatDateTimePL } from "@/lib/dates";
import type { AdminCustomerDetails } from "@/lib/types/admin-customers";
import { CustomerData } from "./CustomerData";
import { CustomerTypeBadge } from "./CustomersTable";

const { details: content, list } = adminCustomersContent;

export function CustomerDetails({ customer }: { customer: AdminCustomerDetails }) {
  const { ref, phone, orders, consents } = customer;
  return (
    <DetailsCard
      title={customer.name || list.noName}
      subtitle={content.since[ref.kind](formatDatePL(customer.since))}
      badge={<CustomerTypeBadge customer={customer} />}
    >
      <Tile heading={content.contact}>
        <a href={`mailto:${customer.email}`} className={compactLinkStyles()}>
          <span className="min-w-0">{customer.email}</span>
        </a>
        <br />
        {phone ? (
          <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className={compactLinkStyles()}>
            {phone}
          </a>
        ) : (
          content.noPhone
        )}
      </Tile>

      <section className="space-y-3">
        <LabelHeading>
          {content.orders} ({orders.length})
        </LabelHeading>
        {orders.length > 0 ? (
          <OrdersTable orders={orders} />
        ) : (
          <p className="text-muted">{content.noOrders}</p>
        )}
      </section>

      <section className="space-y-3">
        <LabelHeading>{content.consents}</LabelHeading>
        {consents.length > 0 ? (
          <ul className="divide-y divide-border">
            {consents.map((consent) => (
              <li
                key={consent.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5"
              >
                <div className="min-w-0">
                  <p className="font-semibold">{content.consentType(consent.type)}</p>
                  <p className="text-[13px] wrap-anywhere text-muted">
                    {content.consentDetails(
                      formatDateTimePL(consent.createdAt),
                      consent.source,
                      consent.documentVersion,
                    )}
                  </p>
                </div>
                <Badge tone={consent.granted ? "success" : "neutral"}>
                  {consent.granted ? content.granted : content.withdrawn}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">{content.noConsents}</p>
        )}
      </section>

      <CustomerData customer={ref} blocker={customer.deletionBlocker} />
    </DetailsCard>
  );
}
