import Link from "next/link";
import { ContactLinks, DetailsCard, Letter, Strong, Tile } from "@/components/admin/Details";
import { LabelHeading } from "@/components/ui/Heading";
import { compactLinkStyles } from "@/components/ui/TextLink";
import { adminInquiriesContent } from "@/content/pl/admin-inquiries";
import { orderHref } from "@/lib/admin/order-paths";
import { formatDateTimePL } from "@/lib/dates";
import type { AdminInquiryDetails } from "@/lib/types/admin-inquiries";
import { InquiryActions } from "./InquiryActions";
import { InquiryNoteForm } from "./InquiryNoteForm";
import { InquiryPhotos } from "./InquiryPhotos";
import { InquiryStatusBadge } from "./InquiryStatusBadge";

const { details: content, note, number } = adminInquiriesContent;

type InquiryDetailsProps = { inquiry: AdminInquiryDetails; listHref: string };

export function InquiryDetails({ inquiry, listHref }: InquiryDetailsProps) {
  const { orderNumber, photos, repliedAt } = inquiry;
  return (
    <DetailsCard
      title={number(inquiry.number)}
      subtitle={content.created(formatDateTimePL(inquiry.createdAt))}
      badge={<InquiryStatusBadge status={inquiry.status} />}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Tile heading={content.contact}>
          <ContactLinks email={inquiry.email} phone={inquiry.phone} noPhone={content.noPhone} />
        </Tile>
        <Tile heading={content.equipment}>
          <Strong>{inquiry.equipment ?? content.noEquipment}</Strong>
          <p>{repliedAt ? content.replied(formatDateTimePL(repliedAt)) : content.notReplied}</p>
          {orderNumber !== null && (
            <Link href={orderHref(orderNumber)} className={compactLinkStyles("font-semibold")}>
              {content.order(orderNumber)}
            </Link>
          )}
        </Tile>
      </div>

      <Letter heading={content.description} text={inquiry.description} />
      {photos.length > 0 && (
        <section className="space-y-3">
          <LabelHeading>
            {content.photos} ({photos.length})
          </LabelHeading>
          <InquiryPhotos photos={photos} />
        </section>
      )}
      <InquiryActions inquiry={inquiry} listHref={listHref} />
      <section className="space-y-3">
        <LabelHeading>{note.heading}</LabelHeading>
        <InquiryNoteForm inquiry={inquiry} />
      </section>
    </DetailsCard>
  );
}
