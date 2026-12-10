import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { payrollNet } from "./calc";

/** Creates a draft payroll line for every active employee that does not have one for `month`.
 *  Approved commissions of that month are added automatically. Idempotent. */
export async function generatePayroll(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("invalid month");
  const emps = await db.select().from(schema.employees).where(eq(schema.employees.status, "active"));
  const existing = await db
    .select({ employeeId: schema.payroll.employeeId })
    .from(schema.payroll)
    .where(eq(schema.payroll.month, month));
  const have = new Set(existing.map((r) => r.employeeId));
  const comm = await db
    .select({ employeeId: schema.commissions.employeeId, total: sql<number>`sum(${schema.commissions.amount})` })
    .from(schema.commissions)
    .where(and(eq(schema.commissions.month, month), eq(schema.commissions.status, "approved")))
    .groupBy(schema.commissions.employeeId);
  const commBy = new Map(comm.map((c) => [c.employeeId, Number(c.total)]));

  const toInsert = emps
    .filter((e) => !have.has(e.id))
    .map((e) => {
      const line = {
        employeeId: e.id,
        month,
        baseSalary: e.baseSalary,
        allowances: e.allowances,
        commissions: commBy.get(e.id) ?? 0,
        bonuses: 0,
        deductions: 0,
        status: "draft",
      };
      return { ...line, net: payrollNet(line) };
    });
  if (toInsert.length) await db.insert(schema.payroll).values(toInsert);
  return { created: toInsert.length, skipped: emps.length - toInsert.length };
}
