import { beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "tafra-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;

// imported after env is set
const { db, schema } = await import("@/server/db");
const { migrate } = await import("drizzle-orm/libsql/migrator");
const crud = await import("@/server/services/crud");
const { generatePayroll } = await import("@/server/services/payroll");

const admin = { id: 1, name: "Admin", role: "admin" as const, employeeId: null };
let salesEmp: number;
let otherEmp: number;

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [a, b] = await db
    .insert(schema.employees)
    .values([
      { name: "Sales", baseSalary: 10000, allowances: 1000, commissionRate: 5 },
      { name: "Designer", baseSalary: 8000 },
    ])
    .returning();
  salesEmp = a.id;
  otherEmp = b.id;
});

describe("crud + business rules", () => {
  it("activating a contract creates one commission", async () => {
    const client = await crud.createRecord(admin, "clients", { name: "Client A" });
    const c = await crud.createRecord(admin, "contracts", { number: "C-1", title: "T", clientId: client.id, value: 200000, salesEmployeeId: salesEmp, startDate: "2026-03-10" });
    await crud.updateRecord(admin, "contracts", Number(c.id), { status: "active" });
    await crud.updateRecord(admin, "contracts", Number(c.id), { status: "completed" });
    await crud.updateRecord(admin, "contracts", Number(c.id), { status: "active" });
    const list = await crud.listRecords(admin, "commissions", { filters: { contractId: String(c.id) } });
    expect(list.total).toBe(1);
    expect(list.rows[0]).toMatchObject({ amount: 10000, month: "2026-03", status: "pending" });
  });

  it("payments update invoice paid amount and status", async () => {
    const client = await crud.createRecord(admin, "clients", { name: "Client B" });
    const inv = await crud.createRecord(admin, "invoices", { number: "I-1", clientId: client.id, issueDate: "2026-03-01", dueDate: "2099-01-01", amount: 1000, tax: 140, status: "sent" });
    expect(inv.total).toBe(1140);
    const p = await crud.createRecord(admin, "payments", { invoiceId: inv.id, amount: 140, date: "2026-03-02" });
    expect((await crud.getRecord(admin, "invoices", Number(inv.id))).row).toMatchObject({ paidAmount: 140, status: "partial" });
    await crud.createRecord(admin, "payments", { invoiceId: inv.id, amount: 1000, date: "2026-03-03" });
    expect((await crud.getRecord(admin, "invoices", Number(inv.id))).row).toMatchObject({ status: "paid" });
    await crud.deleteRecord(admin, "payments", Number(p.id));
    expect((await crud.getRecord(admin, "invoices", Number(inv.id))).row).toMatchObject({ paidAmount: 1000, status: "partial" });
  });

  it("payroll generation includes approved commissions and is idempotent", async () => {
    const list = await crud.listRecords(admin, "commissions", {});
    await crud.updateRecord(admin, "commissions", Number(list.rows[0].id), { status: "approved" });
    expect(await generatePayroll("2026-03")).toEqual({ created: 2, skipped: 0 });
    expect(await generatePayroll("2026-03")).toEqual({ created: 0, skipped: 2 });
    const pr = await crud.listRecords(admin, "payroll", { filters: { employeeId: String(salesEmp) } });
    expect(pr.rows[0]).toMatchObject({ commissions: 10000, net: 21000 });
    await crud.updateRecord(admin, "payroll", Number(pr.rows[0].id), { status: "paid" });
    const after = await crud.listRecords(admin, "commissions", {});
    expect(after.rows[0].status).toBe("paid");
  });

  it("enforces role access and row scope", async () => {
    const employee = { id: 9, name: "E", role: "employee" as const, employeeId: otherEmp };
    await expect(crud.listRecords(employee, "invoices")).rejects.toMatchObject({ status: 403 });
    const mine = await crud.createRecord(employee, "tasks", { title: "Mine", assigneeId: salesEmp });
    expect(mine.assigneeId).toBe(otherEmp); // forced to self
    const theirs = await crud.createRecord(admin, "tasks", { title: "Theirs", assigneeId: salesEmp });
    await expect(crud.updateRecord(employee, "tasks", Number(theirs.id), { status: "done" })).rejects.toMatchObject({ status: 404 });
    const visible = await crud.listRecords(employee, "tasks");
    expect(visible.rows.map((r) => r.title)).toEqual(["Mine"]);
  });

  it("never returns password hashes", async () => {
    const u = await crud.createRecord(admin, "users", { name: "U", email: "u@x.com", password: "secret123", role: "employee" });
    expect(u).not.toHaveProperty("passwordHash");
    expect(u).not.toHaveProperty("password");
  });
});
