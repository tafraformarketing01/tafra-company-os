/** Business timezone — all "today / this month" logic uses Cairo time, not the server's UTC clock. */
export const APP_TZ = process.env.NEXT_PUBLIC_APP_TZ ?? "Africa/Cairo";

export function localDate(d: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: APP_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
export function localMonth(d: Date = new Date()): string {
  return localDate(d).slice(0, 7);
}
export function addDays(days: number): string {
  return localDate(new Date(Date.now() + days * 864e5));
}
