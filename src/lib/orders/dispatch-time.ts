import { ProductAvailability } from "@/generated/prisma/enums";

const readyDispatchDays = 2;

type DispatchProduct = {
  availability: ProductAvailability;
  leadTimeDays: number | null;
};

export function getDispatchDays({ availability, leadTimeDays }: DispatchProduct): number {
  return availability === ProductAvailability.MADE_TO_ORDER
    ? Math.max(leadTimeDays ?? readyDispatchDays, readyDispatchDays)
    : readyDispatchDays;
}
