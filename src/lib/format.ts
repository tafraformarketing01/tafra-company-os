import { localDate, localMonth } from "./time";
const nf = new Intl.NumberFormat("ar-EG-u-nu-latn", { maximumFractionDigits: 2 });

export const CURRENCY = "ج.م";

// Wrap digits in a left-to-right isolate so "-1,250" keeps its minus sign on the left inside Arabic text.
const iso = (s: string) => `\u2066${s}\u2069`;
export function money(v: unknown): string {
  const n = Number(v ?? 0);
  return `${iso(nf.format(Number.isFinite(n) ? n : 0))} ${CURRENCY}`;
}
export function num(v: unknown): string {
  const n = Number(v ?? 0);
  return iso(nf.format(Number.isFinite(n) ? n : 0));
}
export function date(v: unknown): string {
  if (!v) return "—";
  const d = new Date(String(v).length === 7 ? `${v}-01` : String(v));
  if (Number.isNaN(d.getTime())) return String(v);
  return String(v).length === 7
    ? d.toLocaleDateString("ar-EG-u-nu-latn", { year: "numeric", month: "long" })
    : d.toLocaleDateString("ar-EG-u-nu-latn", { year: "numeric", month: "short", day: "numeric" });
}
export const today = () => localDate();
export const thisMonth = () => localMonth();
