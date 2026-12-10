// Pure business calculations — unit tested, no DB access.
const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const round2 = (v: number) => Math.round(v * 100) / 100;

export function payrollNet(p: { baseSalary?: unknown; allowances?: unknown; commissions?: unknown; bonuses?: unknown; deductions?: unknown }) {
  return round2(n(p.baseSalary) + n(p.allowances) + n(p.commissions) + n(p.bonuses) - n(p.deductions));
}

export function commissionAmount(baseAmount: unknown, ratePercent: unknown) {
  return round2((n(baseAmount) * n(ratePercent)) / 100);
}

export function invoiceTotal(amount: unknown, tax: unknown) {
  return round2(n(amount) + n(tax));
}

export type InvoiceStatus = "draft" | "sent" | "partial" | "paid" | "overdue" | "cancelled";

export function invoiceStatus(cur: string, total: number, paid: number, dueDate: string | null, today: string): InvoiceStatus {
  if (cur === "cancelled") return "cancelled";
  if (total > 0 && paid >= total - 0.005) return "paid";
  if (paid > 0) return dueDate && dueDate < today ? "overdue" : "partial";
  if (cur === "draft") return "draft";
  if (dueDate && dueDate < today) return "overdue";
  return cur === "paid" || cur === "partial" || cur === "overdue" ? "sent" : (cur as InvoiceStatus);
}
