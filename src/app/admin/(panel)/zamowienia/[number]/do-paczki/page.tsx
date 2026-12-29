import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BodyRow, HeadCell, TableHead } from "@/components/admin/Table";
import { BackLink } from "@/components/shop/BackLink";
import { PageHeading } from "@/components/ui/Heading";
import { Logo } from "@/components/ui/Logo";
import { PrintButton } from "@/components/ui/PrintButton";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { adminOrdersContent } from "@/content/pl/admin-orders";
import { orderHref, packingSlipHref, parseOrderNumber } from "@/lib/admin/order-paths";
import { getPackingSlip } from "@/lib/admin/packing-slip";
import { requireAdmin } from "@/lib/auth/session";
import { formatDatePL } from "@/lib/dates";

const { packingSlip: content, actions, title } = adminOrdersContent;

type PackingSlipPageProps = { params: Promise<{ number: string }> };

export async function generateMetadata({ params }: PackingSlipPageProps): Promise<Metadata> {
  const number = parseOrderNumber((await params).number);
  return {
    title: {
      absolute: adminContent.metaTitle(
        number === null ? title : `${actions.packingSlip} #${number}`,
      ),
    },
  };
}

// Printed, it is alone on the page and always light: the panel around it is not for paper.
export default async function PackingSlipPage({ params }: PackingSlipPageProps) {
  const number = parseOrderNumber((await params).number);
  await requireAdmin(number === null ? adminPaths.orders : packingSlipHref(number));
  if (number === null) notFound();
  const slip = await getPackingSlip(number);
  if (!slip) notFound();
  const pieces = slip.items.reduce((sum, { quantity }) => sum + quantity, 0);

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <BackLink href={orderHref(number)} label={content.back(number)} />
        <PrintButton label={content.print} />
      </div>
      <article className="flex flex-col gap-6 rounded-card bg-surface p-4 sm:p-8 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <PageHeading size="panel">{content.title(slip.number)}</PageHeading>
            <p className="text-muted">{content.placed(formatDatePL(slip.createdAt))}</p>
          </div>
          <Logo className="h-12" />
        </header>
        <dl className="grid gap-4 wrap-anywhere sm:grid-cols-2">
          <div>
            <dt className="text-[13px] text-muted">{content.recipient}</dt>
            <dd className="font-semibold">{slip.recipient}</dd>
          </div>
          <div>
            <dt className="text-[13px] text-muted">{content.delivery}</dt>
            <dd className="font-semibold">{slip.shippingName}</dd>
            {slip.destination.map((line) => (
              <dd key={line}>{line}</dd>
            ))}
          </div>
        </dl>
        <table className="w-full">
          <caption className="pb-2 text-left text-lg font-bold">{content.items}</caption>
          <TableHead>
            <HeadCell>{content.product}</HeadCell>
            <HeadCell className="text-right">{content.quantity}</HeadCell>
          </TableHead>
          <tbody>
            {slip.items.map(({ id, name, sku, quantity }) => (
              <BodyRow key={id} className="break-inside-avoid">
                <th scope="row" className="px-3 py-3 text-left font-semibold wrap-anywhere">
                  {name}
                  <span className="block text-[13px] font-normal text-muted">
                    {content.sku} {sku}
                  </span>
                </th>
                <td className="px-3 py-3 text-right text-lg font-bold">{quantity}</td>
              </BodyRow>
            ))}
          </tbody>
        </table>
        <div>
          <p className="font-semibold">{content.pieces(pieces)}</p>
          {slip.hasRefunds && <p className="text-muted print:hidden">{content.refunded}</p>}
        </div>
      </article>
    </div>
  );
}
