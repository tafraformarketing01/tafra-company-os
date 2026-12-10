import { and, asc, desc, eq, inArray, like, or, sql, type SQL } from "drizzle-orm";
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import { db, schema } from "../db";
import { ENTITIES, ENTITY_KEYS, canRead, canWrite, type Entity, type EntityKey, type Role } from "@/lib/entities";
import { entitySchema } from "@/lib/validation";
import { HttpError, forbidden, notFound } from "../http";
import { afterDelete, afterSave, beforeSave } from "./hooks";

export type Actor = { id: number; name: string; role: Role; employeeId: number | null };
type Row = Record<string, unknown>;

export const TABLES: Record<EntityKey, SQLiteTable> = {
  clients: schema.clients,
  leads: schema.leads,
  contracts: schema.contracts,
  projects: schema.projects,
  tasks: schema.tasks,
  content: schema.contentItems,
  campaigns: schema.campaigns,
  invoices: schema.invoices,
  payments: schema.payments,
  expenses: schema.expenses,
  employees: schema.employees,
  payroll: schema.payroll,
  commissions: schema.commissions,
  users: schema.users,
};

/** Columns are looked up by the field keys declared in ENTITIES (which mirror the Drizzle property names). */
export function col(table: SQLiteTable, key: string): SQLiteColumn {
  const c = (table as unknown as Record<string, SQLiteColumn>)[key];
  if (!c) throw new Error(`Unknown column ${key}`);
  return c;
}

const SENSITIVE = new Set(["passwordHash"]);
function clean(row: Row): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(row)) if (!SENSITIVE.has(k)) out[k] = v;
  return out;
}

function getEntity(key: string): Entity {
  const e = (ENTITIES as Record<string, Entity>)[key];
  if (!e) throw notFound();
  return e;
}

/** Row-level scope: e.g. an "employee" only sees tasks assigned to them. */
function scopeFilter(actor: Actor, e: Entity, table: SQLiteTable): SQL | undefined {
  if (!e.ownField || !e.ownFor?.includes(actor.role)) return undefined;
  return eq(col(table, e.ownField), actor.employeeId ?? -1);
}

export type ListParams = {
  q?: string;
  status?: string;
  page?: number;
  pageSize?: number;
  filters?: Record<string, string>;
};

export async function listRecords(actor: Actor, key: string, p: ListParams = {}) {
  const e = getEntity(key);
  if (!canRead(actor.role, e)) throw forbidden();
  const table = TABLES[e.key];
  const page = Math.max(1, Math.floor(p.page ?? 1));
  const pageSize = Math.min(200, Math.max(1, Math.floor(p.pageSize ?? 25)));

  const conds: SQL[] = [];
  const scope = scopeFilter(actor, e, table);
  if (scope) conds.push(scope);
  const q = p.q?.trim().slice(0, 100);
  if (q) {
    const pattern = `%${q.replace(/[%_]/g, "")}%`;
    const ors = e.searchFields.map((f) => like(col(table, f), pattern));
    if (ors.length) conds.push(or(...ors)!);
  }
  if (p.status && e.statusField) conds.push(eq(col(table, e.statusField), p.status));
  for (const [k, v] of Object.entries(p.filters ?? {})) {
    const f = e.fields.find((x) => x.key === k);
    if (!f || v === "") continue;
    if (f.type === "relation") conds.push(eq(col(table, k), Number(v)));
    else if (f.type === "select") conds.push(eq(col(table, k), v));
    else if (f.type === "month" || f.type === "date") conds.push(like(col(table, k), `${v.replace(/[%_]/g, "")}%`));
  }
  const where = conds.length ? and(...conds) : undefined;

  const order = e.sortField ? [desc(col(table, e.sortField)), desc(col(table, "id"))] : [desc(col(table, "id"))];
  const [rows, [{ count }]] = await Promise.all([
    db
      .select()
      .from(table)
      .where(where)
      .orderBy(...order)
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ count: sql<number>`count(*)` }).from(table).where(where),
  ]);

  return {
    rows: (rows as Row[]).map(clean),
    total: Number(count),
    page,
    pageSize,
    lookups: await resolveLookups(e, rows as Row[]),
  };
}

/** One query per relation field (no N+1): { fieldKey: { id: label } } */
async function resolveLookups(e: Entity, rows: Row[]) {
  const out: Record<string, Record<number, string>> = {};
  await Promise.all(
    e.fields
      .filter((f) => f.type === "relation" && f.relation)
      .map(async (f) => {
        const ids = [...new Set(rows.map((r) => r[f.key]).filter((v): v is number => typeof v === "number"))];
        out[f.key] = {};
        if (!ids.length) return;
        const target = ENTITIES[f.relation!];
        const t = TABLES[target.key];
        const res = (await db
          .select({ id: col(t, "id"), label: col(t, target.titleField) })
          .from(t)
          .where(inArray(col(t, "id"), ids))) as { id: number; label: string | null }[];
        for (const r of res) out[f.key][r.id] = r.label ?? `#${r.id}`;
      }),
  );
  return out;
}

async function fetchScoped(actor: Actor, e: Entity, id: number): Promise<Row> {
  const table = TABLES[e.key];
  const scope = scopeFilter(actor, e, table);
  const [row] = (await db
    .select()
    .from(table)
    .where(and(eq(col(table, "id"), id), ...(scope ? [scope] : [])))
    .limit(1)) as Row[];
  if (!row) throw notFound();
  return row;
}

export async function getRecord(actor: Actor, key: string, id: number) {
  const e = getEntity(key);
  if (!canRead(actor.role, e)) throw forbidden();
  const row = await fetchScoped(actor, e, id);
  return { row: clean(row), lookups: await resolveLookups(e, [row]) };
}

function enforceOwnership(actor: Actor, e: Entity, data: Row) {
  if (e.ownField && e.ownFor?.includes(actor.role)) {
    if (!actor.employeeId) throw new HttpError(403, "forbidden", "حسابك غير مرتبط بملف موظف");
    data[e.ownField] = actor.employeeId;
  }
}

export async function createRecord(actor: Actor, key: string, input: unknown) {
  const e = getEntity(key);
  if (!canWrite(actor.role, e)) throw forbidden();
  const data = entitySchema(e).parse(input) as Row;
  if (e.key === "users" && !data.password) {
    throw new HttpError(422, "validation", "بيانات غير صحيحة", { password: "كلمة المرور مطلوبة" });
  }
  // apply defaults for omitted selects
  for (const f of e.fields) if ((data[f.key] === null || data[f.key] === undefined) && f.default !== undefined) data[f.key] = f.default;
  enforceOwnership(actor, e, data);
  const prepared = await beforeSave(e.key, data, null);
  const table = TABLES[e.key];
  const [row] = (await db.insert(table).values(prepared).returning()) as Row[];
  await afterSave(e.key, row, null, actor);
  await logActivity(actor, "create", e, row);
  return clean(row);
}

export async function updateRecord(actor: Actor, key: string, id: number, input: unknown) {
  const e = getEntity(key);
  if (!canWrite(actor.role, e)) throw forbidden();
  const existing = await fetchScoped(actor, e, id);
  const data = entitySchema(e, { partial: true }).parse(input) as Row;
  for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
  if (e.ownField && e.ownFor?.includes(actor.role)) delete data[e.ownField]; // cannot re-assign away
  if (e.key === "users" && id === actor.id && (data.role !== undefined && data.role !== "admin" || data.active === false)) {
    throw new HttpError(409, "conflict", "لا يمكنك إزالة صلاحية المدير أو تعطيل حسابك الحالي");
  }
  const prepared = await beforeSave(e.key, data, existing);
  if (!Object.keys(prepared).length) return clean(existing);
  const table = TABLES[e.key];
  const [row] = (await db.update(table).set(prepared).where(eq(col(table, "id"), id)).returning()) as Row[];
  await afterSave(e.key, row, existing, actor);
  await logActivity(actor, "update", e, row);
  return clean(row);
}

export async function deleteRecord(actor: Actor, key: string, id: number) {
  const e = getEntity(key);
  if (!canWrite(actor.role, e)) throw forbidden();
  const existing = await fetchScoped(actor, e, id);
  if (e.key === "users" && id === actor.id) throw new HttpError(409, "conflict", "لا يمكنك حذف حسابك الحالي");
  const table = TABLES[e.key];
  await db.delete(table).where(eq(col(table, "id"), id));
  await afterDelete(e.key, existing);
  await logActivity(actor, "delete", e, existing);
}

/** Lightweight {id,label} list for dropdowns. Allowed if the actor can read the target
 *  OR can write a module that links to it (e.g. an employee picking an assignee). */
export async function relationOptions(actor: Actor, key: string, q?: string) {
  const target = getEntity(key);
  const allowed =
    canRead(actor.role, target) ||
    ENTITY_KEYS.some((k) => {
      const e = ENTITIES[k];
      return canWrite(actor.role, e) && e.fields.some((f) => f.relation === target.key);
    });
  if (!allowed || target.key === "users") throw forbidden();
  const t = TABLES[target.key];
  const conds: SQL[] = [];
  if (q?.trim()) conds.push(like(col(t, target.titleField), `%${q.trim().replace(/[%_]/g, "").slice(0, 100)}%`));
  if (target.key === "employees") conds.push(sql`${col(t, "status")} != 'terminated'`);
  const rows = (await db
    .select({ id: col(t, "id"), label: col(t, target.titleField) })
    .from(t)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(asc(col(t, target.titleField)))
    .limit(500)) as { id: number; label: string | null }[];
  return rows.map((r) => ({ id: r.id, label: r.label ?? `#${r.id}` }));
}

async function logActivity(actor: Actor, action: string, e: Entity, row: Row) {
  const title = row[e.titleField];
  await db.insert(schema.activityLog).values({
    userId: actor.id,
    userName: actor.name,
    action,
    entity: e.key,
    entityId: Number(row.id),
    summary: `${e.singular}: ${title ?? `#${row.id}`}`,
  });
}
