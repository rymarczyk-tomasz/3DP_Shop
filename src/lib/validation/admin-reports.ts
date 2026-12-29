import { z } from "zod";
import { warsawDayKey } from "@/lib/warsaw-day";

const maxYears = 3;

// The same date some years later. Only compared as text, so 29 February needs no care.
const yearsLater = (value: string, years: number) =>
  `${Number(value.slice(0, 4)) + years}${value.slice(4)}`;

const day = z.iso.date().refine((value) => value >= "2000-01-01");

const periodFields = { from: day, to: day };

const isPeriod = ({ from, to }: { from: string; to: string }) =>
  from <= to && to < yearsLater(from, maxYears) && to <= warsawDayKey(new Date());

export const reportPeriodSchema = z.object(periodFields).refine(isPeriod);

export const reportExportSchema = z
  .object({ report: z.enum(["sales", "products", "codes"]), ...periodFields })
  .refine(isPeriod);
