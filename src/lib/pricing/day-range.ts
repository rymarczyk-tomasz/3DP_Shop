import { addDays, warsawDayKey, warsawDayStart } from "@/lib/warsaw-day";

// The dates of a promotion or a code as Polish calendar days, both included. An empty day means
// "from now" or "until switched off".
export type DayRange = { from: string; to: string };

export type DateRange = { startsAt: Date | null; endsAt: Date | null };

export const noDates: DateRange = { startsAt: null, endsAt: null };

export function toDayRange({ startsAt, endsAt }: DateRange): DayRange {
  return {
    from: startsAt ? warsawDayKey(startsAt) : "",
    // The end is the first moment without the promotion, midnight after the last day.
    to: endsAt ? warsawDayKey(new Date(endsAt.getTime() - 1)) : "",
  };
}

// A day that did not change keeps its exact time, which may come from outside the form.
export function toDateRange({ from, to }: DayRange, saved: DateRange): DateRange {
  const before = toDayRange(saved);
  return {
    startsAt: from === before.from ? saved.startsAt : from ? warsawDayStart(from) : null,
    endsAt: to === before.to ? saved.endsAt : to ? warsawDayStart(addDays(to, 1)) : null,
  };
}
