import { describe, expect, it } from "vitest";
import { commissionAmount, invoiceStatus, invoiceTotal, payrollNet } from "@/server/services/calc";

describe("business calculations", () => {
  it("computes payroll net", () => {
    expect(payrollNet({ baseSalary: 10000, allowances: 1000, commissions: 2500.5, bonuses: 500, deductions: 300 })).toBe(13700.5);
    expect(payrollNet({})).toBe(0);
  });
  it("computes commission", () => {
    expect(commissionAmount(100000, 5)).toBe(5000);
    expect(commissionAmount(33333, 3.5)).toBe(1166.66);
  });
  it("computes invoice totals", () => {
    expect(invoiceTotal(10000, 1400)).toBe(11400);
  });
  it("derives invoice status", () => {
    expect(invoiceStatus("sent", 1000, 1000, null, "2026-01-01")).toBe("paid");
    expect(invoiceStatus("sent", 1000, 400, "2026-02-01", "2026-01-01")).toBe("partial");
    expect(invoiceStatus("sent", 1000, 400, "2025-12-01", "2026-01-01")).toBe("overdue");
    expect(invoiceStatus("paid", 1000, 0, "2026-02-01", "2026-01-01")).toBe("sent");
    expect(invoiceStatus("draft", 1000, 0, "2025-12-01", "2026-01-01")).toBe("draft");
    expect(invoiceStatus("cancelled", 1000, 1000, null, "2026-01-01")).toBe("cancelled");
  });
});
