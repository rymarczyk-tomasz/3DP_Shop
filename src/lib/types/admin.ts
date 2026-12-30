import type { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import type { ShopAlerts } from "@/lib/alerts/current";
import type { ParcelProblem } from "@/lib/shipping/parcel-problem";
import type { AdminReturnRow } from "@/lib/types/admin-returns";

export type AdminActionFailure = "unauthorized" | "rate_limited" | "invalid_input" | "server_error";

export type AdminActionResult<T = void, E extends string = never> =
  { ok: true; data: T } | { ok: false; error: AdminActionFailure | E };

// What every admin action knows about its caller. The IP goes only to AuditLog.
export type AdminContext = { actorId: string; actorLabel: string; ip: string | null };

// A product to tick in a form. One of the past is offered only where it is already chosen.
export type ProductChoice = { id: string; name: string; deleted?: boolean };

export type DailySales = { day: string; gross: number };

export type SalesSummary = {
  currentGross: number;
  previousGross: number;
  // Whole percent against the previous 30 days; null when those days
  // brought nothing after refunds, because a percentage of zero or less means nothing.
  changePercent: number | null;
  orderCount: number;
  averageBasketGross: number;
};

export type ToPrintRow = { sku: string; name: string; quantity: number };

export type RecentOrder = {
  number: number;
  customerName: string;
  createdAt: Date;
  totalGross: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
};

export type ParcelToCheck = { number: number; problem: ParcelProblem; since: Date };

export type Dashboard = {
  sales: SalesSummary;
  dailySales: DailySales[];
  toShipCount: number;
  transfersToConfirmCount: number;
  toPrint: { total: number; rows: ToPrintRow[] };
  // The closest deadlines first.
  openReturns: { total: number; rows: AdminReturnRow[] };
  recentOrders: RecentOrder[];
  // Coming back or standing still, the longest first.
  parcels: { total: number; rows: ParcelToCheck[] };
  pendingReviews: number;
  alerts: ShopAlerts;
};
