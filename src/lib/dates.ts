const dateTimeFormatter = new Intl.DateTimeFormat("pl-PL", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Warsaw",
});

// Payment deadlines and similar moments, always in Polish time, wherever the server runs.
export function formatDateTimePL(date: Date): string {
  return dateTimeFormatter.format(date);
}

const dateFormatter = new Intl.DateTimeFormat("pl-PL", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Warsaw",
});

const dayMonthFormatter = new Intl.DateTimeFormat("pl-PL", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "Europe/Warsaw",
});

// "28.10.2026", for order lists.
export function formatDatePL(date: Date): string {
  return dateFormatter.format(date);
}

// "28.10", for the steps of the order progress bar.
export function formatDayMonthPL(date: Date): string {
  return dayMonthFormatter.format(date);
}

const weekdayDateFormatter = new Intl.DateTimeFormat("pl-PL", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Europe/Warsaw",
});

// "Poniedziałek, 2 listopada", for the heading of the admin dashboard.
export function formatWeekdayDatePL(date: Date): string {
  const text = weekdayDateFormatter.format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const dayTimeFormatter = new Intl.DateTimeFormat("pl-PL", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Warsaw",
});

// "02.11, 09:14", for order tables in the admin panel.
export function formatDayTimePL(date: Date): string {
  return dayTimeFormatter.format(date);
}
