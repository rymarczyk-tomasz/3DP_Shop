import { Plus } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ListCard } from "@/components/admin/ListNavigation";
import { AutoPromotionsTable } from "@/components/admin/promotions/AutoPromotionsTable";
import { DiscountCodesTable } from "@/components/admin/promotions/DiscountCodesTable";
import { ButtonLink } from "@/components/ui/Button";
import { PageHeading, SectionHeading } from "@/components/ui/Heading";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { adminPromotionsContent as content } from "@/content/pl/admin-promotions";
import { listDiscountCodes, listPromotions } from "@/lib/admin/promotions";
import { requireAdmin } from "@/lib/auth/session";
import { fetchFreeShippingThreshold } from "@/lib/cart/cart-view";
import { formatPLN } from "@/lib/money";

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(content.title) } };

type SectionProps = {
  title: string;
  count: number;
  empty: string;
  buttons: readonly { href: string; label: string }[];
  children: ReactNode;
};

function Section({ title, count, empty, buttons, children }: SectionProps) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading>
          {title} <span className="text-muted">{count}</span>
        </SectionHeading>
        <div className="flex flex-wrap gap-2">
          {buttons.map(({ href, label }) => (
            <ButtonLink key={href} href={href} size="sm">
              <Plus aria-hidden className="size-4" />
              {label}
            </ButtonLink>
          ))}
        </div>
      </div>
      <ListCard>{count > 0 ? children : <p className="text-muted">{empty}</p>}</ListCard>
    </section>
  );
}

export default async function AdminPromotionsPage() {
  await requireAdmin(adminPaths.promotions);
  const [codes, promotions, threshold] = await Promise.all([
    listDiscountCodes(),
    listPromotions(),
    fetchFreeShippingThreshold(),
  ]);
  const { codes: codeTexts, auto } = content;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <PageHeading size="panel">{content.title}</PageHeading>
        {threshold !== null && (
          <p className="mt-1 text-muted">{content.freeShipping(formatPLN(threshold))}</p>
        )}
      </div>
      <Section
        title={codeTexts.title}
        count={codes.length}
        empty={codeTexts.empty}
        buttons={[{ href: adminPaths.newDiscountCode, label: codeTexts.add }]}
      >
        <DiscountCodesTable codes={codes} />
      </Section>
      <Section
        title={auto.title}
        count={promotions.length}
        empty={auto.empty}
        buttons={[
          { href: adminPaths.newScheduledSale, label: auto.addSale },
          { href: adminPaths.newBundle, label: auto.addBundle },
        ]}
      >
        <AutoPromotionsTable promotions={promotions} />
      </Section>
    </div>
  );
}
