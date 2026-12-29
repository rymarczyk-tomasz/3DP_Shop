import type { Prisma } from "@/generated/prisma/client";
import { RequestStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import type {
  AdminInquiryDetails,
  AdminInquiryList,
  AdminInquiryRow,
} from "@/lib/types/admin-inquiries";

export const adminInquiriesPageSize = 25;

const aboutLength = 120;

const rowSelect = {
  number: true,
  description: true,
  email: true,
  status: true,
  createdAt: true,
  _count: { select: { photos: true } },
} satisfies Prisma.CustomRequestSelect;

function toRow({
  description,
  _count,
  ...row
}: Prisma.CustomRequestGetPayload<{ select: typeof rowSelect }>): AdminInquiryRow {
  const line = description.replace(/\s+/g, " ");
  const about = line.length > aboutLength ? `${line.slice(0, aboutLength).trimEnd()}…` : line;
  return { ...row, about, photos: _count.photos };
}

// The newest first.
export async function adminInquiryRows(
  where: Prisma.CustomRequestWhereInput,
  page: { skip?: number; take?: number } = {},
): Promise<AdminInquiryRow[]> {
  const rows = await db.customRequest.findMany({
    where,
    orderBy: { number: "desc" },
    select: rowSelect,
    ...page,
  });
  return rows.map(toRow);
}

// One page of a tab, or of all inquiries. A page past the end shows the last one.
export async function listAdminInquiries({
  status,
  page,
}: {
  status?: RequestStatus;
  page: number;
}): Promise<AdminInquiryList> {
  const groups = await db.customRequest.groupBy({ by: ["status"], _count: { _all: true } });
  const countOf = (wanted: RequestStatus) =>
    groups.find((group) => group.status === wanted)?._count._all ?? 0;
  const counts: AdminInquiryList["counts"] = {
    NEW: countOf("NEW"),
    QUOTING: countOf("QUOTING"),
    QUOTE_SENT: countOf("QUOTE_SENT"),
    ACCEPTED: countOf("ACCEPTED"),
    REJECTED: countOf("REJECTED"),
  };
  const total = status
    ? counts[status]
    : Object.values(counts).reduce((sum, count) => sum + count, 0);
  const totalPages = Math.max(Math.ceil(total / adminInquiriesPageSize), 1);
  const current = Math.min(page, totalPages);
  const inquiries = await adminInquiryRows(status ? { status } : {}, {
    skip: (current - 1) * adminInquiriesPageSize,
    take: adminInquiriesPageSize,
  });
  return { inquiries, page: current, totalPages, counts };
}

// Everything the panel shows about one inquiry. The caller has already checked the admin.
export async function getAdminInquiry(number: number): Promise<AdminInquiryDetails | null> {
  const inquiry = await db.customRequest.findUnique({
    where: { number },
    select: {
      id: true,
      number: true,
      status: true,
      createdAt: true,
      repliedAt: true,
      email: true,
      phone: true,
      equipment: true,
      description: true,
      adminNote: true,
      order: { select: { number: true } },
      photos: { orderBy: { sortOrder: "asc" }, select: { id: true, width: true, height: true } },
    },
  });
  if (!inquiry) return null;
  const { adminNote, order, ...rest } = inquiry;
  return { ...rest, note: adminNote, orderNumber: order?.number ?? null };
}
