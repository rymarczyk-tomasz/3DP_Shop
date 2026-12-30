import { ContactLinks, DetailsCard, Tile } from "@/components/admin/Details";
import { InquiriesTable } from "@/components/admin/inquiries/InquiriesTable";
import { OrdersTable } from "@/components/admin/orders/OrdersTable";
import { Badge } from "@/components/ui/Badge";
import { LabelHeading } from "@/components/ui/Heading";
import { adminCustomersContent } from "@/content/pl/admin-customers";
import { formatDatePL, formatDateTimePL } from "@/lib/dates";
import type { AdminCustomerDetails } from "@/lib/types/admin-customers";
import { ConfirmationLink } from "./ConfirmationLink";
import { CustomerData } from "./CustomerData";
import { CustomerTypeBadge } from "./CustomersTable";

const { details: content, list } = adminCustomersContent;

export function CustomerDetails({ customer }: { customer: AdminCustomerDetails }) {
  const { ref, phone, orders, inquiries, consents } = customer;
  return (
    <DetailsCard
      title={customer.name || list.noName}
      subtitle={content.since[ref.kind](formatDatePL(customer.since))}
      badge={<CustomerTypeBadge customer={customer} />}
    >
      <Tile heading={content.contact}>
        <ContactLinks email={customer.email} phone={phone} noPhone={content.noPhone} />
      </Tile>

      {ref.kind === "account" && !customer.confirmed && (
        <ConfirmationLink userId={ref.id} linkFailed={customer.linkFailed} />
      )}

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

      {inquiries.length > 0 && (
        <section className="space-y-3">
          <LabelHeading>
            {content.inquiries} ({inquiries.length})
          </LabelHeading>
          <InquiriesTable inquiries={inquiries} />
        </section>
      )}

      <section className="space-y-3">
        <LabelHeading>{content.consents}</LabelHeading>
        <p>{content.newsletter[customer.newsletter]}</p>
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
