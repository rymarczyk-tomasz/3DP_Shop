import { z } from "zod";
import { daysBetween, warsawDayKey } from "@/lib/warsaw-day";

export const maxReportDays = 3 * 366;

const day = z.iso.date().refine((value) => value >= "2000-01-01");

const periodFields = { from: day, to: day };

const isPeriod = ({ from, to }: { from: string; to: string }) =>
  from <= to && daysBetween(from, to) < maxReportDays && to <= warsawDayKey(new Date());

export const reportPeriodSchema = z.object(periodFields).refine(isPeriod);

export const reportExportSchema = z
  .object({ report: z.enum(["sales", "products", "codes"]), ...periodFields })
  .refine(isPeriod);
