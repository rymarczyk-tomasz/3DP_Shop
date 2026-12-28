// Polish calendar days as "YYYY-MM-DD", wherever the server runs. They compare as strings.

// en-CA formats as YYYY-MM-DD.
const warsawDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Warsaw",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// The calendar day in Poland, wherever the server runs.
export function warsawDayKey(date: Date): string {
  return warsawDay.format(date);
}

// The last `days` Polish calendar days, oldest first, ending today. Steps over the calendar, not
// over 24-hour blocks, so the days around a clock change are neither doubled nor skipped.
export function lastDayKeys(now: Date, days: number): string[] {
  const [year, month, day] = warsawDayKey(now).split("-").map(Number) as [number, number, number];
  return Array.from({ length: days }, (_, index) =>
    new Date(Date.UTC(year, month - 1, day - (days - 1 - index))).toISOString().slice(0, 10),
  );
}

// The instant a Polish calendar day begins ("2026-11-13" → 2026-11-12T23:00:00Z in winter). Local
// midnight is never inside a clock change (those happen at 02:00 and 03:00), so it is one of two
// instants: one hour or two hours before midnight UTC.
export function warsawDayStart(dayKey: string): Date {
  const utcMidnight = Date.parse(`${dayKey}T00:00:00Z`);
  for (const offsetHours of [1, 2]) {
    const candidate = new Date(utcMidnight - offsetHours * 60 * 60 * 1000);
    const before = new Date(candidate.getTime() - 1);
    if (warsawDayKey(candidate) === dayKey && warsawDayKey(before) !== dayKey) return candidate;
  }
  throw new RangeError(`Not a calendar day: ${dayKey}`);
}

// "2026-12-28" and 14 → "2027-01-11".
export function addDays(dayKey: string, days: number): string {
  const [year, month, day] = dayKey.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

// Whole calendar days from one day to another; negative when `to` is earlier.
export function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / (24 * 60 * 60 * 1000);
}

// "2027-01-11" → "11.01.2027"
export function formatDayKeyPL(dayKey: string): string {
  return dayKey.split("-").reverse().join(".");
}
