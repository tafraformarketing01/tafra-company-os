import { and, eq, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db, schema } from "../db";
import type { EntityKey } from "@/lib/entities";
import { localDate as today } from "@/lib/time";
import { commissionAmount, invoiceStatus, invoiceTotal, payrollNet } from "./calc";

type Row = Record<string, unknown>;
type Actor = { id: number; name: string };

/** Derived fields computed on the server before INSERT/UPDATE. */
export async function beforeSave(key: EntityKey, data: Row, existing: Row | null): Promise<Row> {
  const merged = { ...(existing ?? {}), ...data };
  switch (key) {
    case "users":
      if (typeof data.password === "string" && data.password) data.passwordHash = await bcrypt.hash(data.password, 12);
      delete data.password;
      break;
    case "invoices":
      data.total = invoiceTotal(merged.amount, merged.tax);
      break;
    case "payroll":
      data.net = payrollNet(merged);
      break;
    case "commissions":
      data.amount = commissionAmount(merged.baseAmount, merged.rate);
      break;
    case "projects":
      if (data.status === "completed") data.progress = 100;
      break;
  }
  return data;
}

/** Cross-module business rules triggered after a write. */
export async function afterSave(key: EntityKey, row: Row, existing: Row | null, _actor: Actor) {
  switch (key) {
    case "payments":
      await recalcInvoice(Number(row.invoiceId));
      if (existing && existing.invoiceId !== row.invoiceId) await recalcInvoice(Number(existing.invoiceId));
      break;
    case "invoices":
      await recalcInvoice(Number(row.id));
      break;
    case "contracts":
      if (row.status === "active" && row.salesEmployeeId && existing?.status !== "active") {
        await createContractCommission(row);
      }
      break;
    case "payroll":
      if (row.status === "paid" && existing?.status !== "paid") {
        await db
          .update(schema.commissions)
          .set({ status: "paid" })
          .where(
            and(
              eq(schema.commissions.employeeId, Number(row.employeeId)),
              eq(schema.commissions.month, String(row.month)),
              eq(schema.commissions.status, "approved"),
            ),
          );
      }
      break;
  }
}

export async function afterDelete(key: EntityKey, row: Row) {
  if (key === "payments") await recalcInvoice(Number(row.invoiceId));
}

export async function recalcInvoice(invoiceId: number) {
  const [inv] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, invoiceId)).limit(1);
  if (!inv) return;
  const [{ paid }] = await db
    .select({ paid: sql<number>`coalesce(sum(${schema.payments.amount}), 0)` })
    .from(schema.payments)
    .where(eq(schema.payments.invoiceId, invoiceId));
  const paidAmount = Math.round(Number(paid) * 100) / 100;
  const status = invoiceStatus(inv.status, inv.total, paidAmount, inv.dueDate, today());
  if (paidAmount !== inv.paidAmount || status !== inv.status) {
    await db.update(schema.invoices).set({ paidAmount, status }).where(eq(schema.invoices.id, invoiceId));
  }
}

/** When a contract becomes active, the sales employee earns a pending commission (once per contract). */
async function createContractCommission(contract: Row) {
  const contractId = Number(contract.id);
  const employeeId = Number(contract.salesEmployeeId);
  const [already] = await db
    .select({ id: schema.commissions.id })
    .from(schema.commissions)
    .where(and(eq(schema.commissions.contractId, contractId), eq(schema.commissions.employeeId, employeeId)))
    .limit(1);
  if (already) return;
  const [emp] = await db
    .select({ rate: schema.employees.commissionRate })
    .from(schema.employees)
    .where(eq(schema.employees.id, employeeId))
    .limit(1);
  if (!emp || !emp.rate) return;
  const base = Number(contract.value ?? 0);
  const month = String(contract.startDate ?? today()).slice(0, 7);
  await db.insert(schema.commissions).values({
    employeeId,
    contractId,
    baseAmount: base,
    rate: emp.rate,
    amount: commissionAmount(base, emp.rate),
    month,
    status: "pending",
    notes: `عمولة تلقائية على العقد ${contract.number}`,
  });
}
