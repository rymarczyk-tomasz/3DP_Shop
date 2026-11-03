const dateTimeFormatter = new Intl.DateTimeFormat("pl-PL", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Warsaw",
});

// Payment deadlines and similar moments, always in Polish time, wherever the server runs.
export function formatDateTimePL(date: Date): string {
  return dateTimeFormatter.format(date);
}
