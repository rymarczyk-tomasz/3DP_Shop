import type { Metadata } from "next";
import { Card } from "@/components/ui/Card";
import { accountPaths } from "@/content/pl/account";
import { returnsContent } from "@/content/pl/returns";
import { requireUser } from "@/lib/auth/session";
import { formatDatePL } from "@/lib/dates";
import { listAccountReturns } from "@/lib/returns/return-views";

const { account: content } = returnsContent;

export const metadata: Metadata = {
  title: { absolute: content.metaTitle },
  robots: { index: false, follow: false },
};

export default async function AccountReturnsPage() {
  const { user } = await requireUser(accountPaths.returns);
  const returns = await listAccountReturns(user.id);

  return (
    <div className="space-y-5">
      <h1 className="font-display text-[32px] uppercase md:text-5xl">{content.heading}</h1>
      {returns.length === 0 ? (
        <Card>
          <p className="text-muted">{content.empty}</p>
        </Card>
      ) : (
        <ul className="space-y-3">
          {returns.map((request) => (
            <li key={request.number}>
              <Card className="flex flex-wrap items-center gap-x-8 gap-y-2 p-5">
                <span className="font-semibold">{returnsContent.number(request.number)}</span>
                <span>{returnsContent.typeShort[request.type]}</span>
                <span className="text-muted">{content.order(request.orderNumber)}</span>
                <span className="text-muted">{formatDatePL(request.createdAt)}</span>
                <span className="font-semibold">{returnsContent.statuses[request.status]}</span>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
