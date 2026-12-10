import { addDays, localDate, localMonth } from "@/lib/time";
import { and, desc, eq, gte, inArray, lt, lte, ne, notInArray, sql } from "drizzle-orm";
import { db, schema } from "../db";

const s = schema;
const sum = (c: unknown) => sql<number>`coalesce(sum(${c}), 0)`;

export function lastMonths(count: number, current = localMonth()): string[] {
  const [y, m] = current.split("-").map(Number);
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

export async function financeSummary(months = 6) {
  const ms = lastMonths(months);
  const start = `${ms[0]}-01`;
  const [income, exp, pay] = await Promise.all([
    db
      .select({ m: sql<string>`substr(${s.payments.date}, 1, 7)`, v: sum(s.payments.amount) })
      .from(s.payments)
      .where(gte(s.payments.date, start))
      .groupBy(sql`1`),
    db
      .select({ m: sql<string>`substr(${s.expenses.date}, 1, 7)`, v: sum(s.expenses.amount) })
      .from(s.expenses)
      .where(and(gte(s.expenses.date, start), ne(s.expenses.category, "salaries")))
      .groupBy(sql`1`),
    db
      .select({ m: s.payroll.month, v: sum(s.payroll.net) })
      .from(s.payroll)
      .where(and(gte(s.payroll.month, ms[0]), eq(s.payroll.status, "paid")))
      .groupBy(s.payroll.month),
  ]);
  const map = (rows: { m: string; v: number }[]) => new Map(rows.map((r) => [r.m, Number(r.v)]));
  const I = map(income), E = map(exp), P = map(pay);
  return ms.map((m) => {
    const revenue = I.get(m) ?? 0;
    const expenses = (E.get(m) ?? 0) + (P.get(m) ?? 0);
    return { month: m, revenue, expenses, profit: revenue - expenses, salaries: P.get(m) ?? 0 };
  });
}

export async function dashboardData(opts: {
  employeeId: number | null;
  finance: boolean;
  sales: boolean;
  /** restrict task/content widgets to the user's own items (employee role) */
  ownOnly: boolean;
  /** entity keys the user may read — activity feed is filtered to these */
  readable: string[];
}) {
  const own = opts.employeeId ?? -1;
  const today = localDate();
  const month = today.slice(0, 7);
  const weekAhead = addDays(7);

  const [clientsActive, projectsActive, tasksOverdue, contentWeek, campaignsActive] = await Promise.all([
    db.select({ c: sql<number>`count(*)` }).from(s.clients).where(eq(s.clients.status, "active")),
    db.select({ c: sql<number>`count(*)` }).from(s.projects).where(inArray(s.projects.status, ["planning", "in_progress"])),
    db
      .select({ c: sql<number>`count(*)` })
      .from(s.tasks)
      .where(and(ne(s.tasks.status, "done"), lt(s.tasks.dueDate, today), opts.ownOnly ? eq(s.tasks.assigneeId, own) : undefined)),
    db
      .select({ c: sql<number>`count(*)` })
      .from(s.contentItems)
      .where(
        and(
          gte(s.contentItems.publishDate, today),
          lte(s.contentItems.publishDate, weekAhead),
          opts.ownOnly ? eq(s.contentItems.assigneeId, own) : undefined,
        ),
      ),
    db
      .select({ c: sql<number>`count(*)`, spent: sum(s.campaigns.spent), budget: sum(s.campaigns.budget) })
      .from(s.campaigns)
      .where(eq(s.campaigns.status, "active")),
  ]);

  const myTasks = opts.employeeId
    ? await db
        .select({ id: s.tasks.id, title: s.tasks.title, dueDate: s.tasks.dueDate, status: s.tasks.status, priority: s.tasks.priority })
        .from(s.tasks)
        .where(and(eq(s.tasks.assigneeId, opts.employeeId), ne(s.tasks.status, "done")))
        .orderBy(s.tasks.dueDate)
        .limit(8)
    : [];

  const upcomingContent = await db
    .select({ id: s.contentItems.id, title: s.contentItems.title, publishDate: s.contentItems.publishDate, platform: s.contentItems.platform, status: s.contentItems.status, client: s.clients.name })
    .from(s.contentItems)
    .leftJoin(s.clients, eq(s.clients.id, s.contentItems.clientId))
    .where(
      and(
        gte(s.contentItems.publishDate, today),
        ne(s.contentItems.status, "published"),
        opts.ownOnly ? eq(s.contentItems.assigneeId, own) : undefined,
      ),
    )
    .orderBy(s.contentItems.publishDate)
    .limit(6);

  let finance = null;
  if (opts.finance) {
    const [series, [recv], [collected], overdue] = await Promise.all([
      financeSummary(6),
      db
        .select({ v: sql<number>`coalesce(sum(${s.invoices.total} - ${s.invoices.paidAmount}), 0)` })
        .from(s.invoices)
        .where(notInArray(s.invoices.status, ["draft", "cancelled", "paid"])),
      db.select({ v: sum(s.payments.amount) }).from(s.payments).where(sql`substr(${s.payments.date},1,7) = ${month}`),
      db
        .select({ id: s.invoices.id, number: s.invoices.number, client: s.clients.name, due: s.invoices.dueDate, remaining: sql<number>`${s.invoices.total} - ${s.invoices.paidAmount}` })
        .from(s.invoices)
        .leftJoin(s.clients, eq(s.clients.id, s.invoices.clientId))
        .where(and(notInArray(s.invoices.status, ["draft", "cancelled", "paid"]), lt(s.invoices.dueDate, today)))
        .orderBy(s.invoices.dueDate)
        .limit(6),
    ]);
    const cur = series[series.length - 1];
    finance = {
      series,
      receivables: Number(recv.v),
      collectedMonth: Number(collected.v),
      expensesMonth: cur.expenses,
      profitMonth: cur.profit,
      overdue,
    };
  }

  let sales = null;
  if (opts.sales) {
    const [byStage, [wonMonth]] = await Promise.all([
      db
        .select({ stage: s.leads.stage, c: sql<number>`count(*)`, v: sum(s.leads.value) })
        .from(s.leads)
        .groupBy(s.leads.stage),
      db
        .select({ c: sql<number>`count(*)`, v: sum(s.contracts.value) })
        .from(s.contracts)
        .where(and(eq(s.contracts.status, "active"), sql`substr(${s.contracts.startDate},1,7) = ${month}`)),
    ]);
    const open = byStage.filter((r) => !["won", "lost"].includes(r.stage));
    sales = {
      byStage: byStage.map((r) => ({ stage: r.stage, count: Number(r.c), value: Number(r.v) })),
      pipelineValue: open.reduce((a, r) => a + Number(r.v), 0),
      openCount: open.reduce((a, r) => a + Number(r.c), 0),
      newContractsMonth: Number(wonMonth.c),
      newContractsValue: Number(wonMonth.v),
    };
  }

  const activity = opts.readable.length
    ? await db.select().from(s.activityLog).where(inArray(s.activityLog.entity, opts.readable)).orderBy(desc(s.activityLog.id)).limit(8)
    : [];

  return {
    counts: {
      clientsActive: Number(clientsActive[0].c),
      projectsActive: Number(projectsActive[0].c),
      tasksOverdue: Number(tasksOverdue[0].c),
      contentWeek: Number(contentWeek[0].c),
      campaignsActive: Number(campaignsActive[0].c),
      campaignsSpent: Number(campaignsActive[0].spent),
      campaignsBudget: Number(campaignsActive[0].budget),
    },
    myTasks,
    upcomingContent,
    finance,
    sales,
    activity,
  };
}

export async function reportsData(year: string) {
  const [expByCat, topClients, campaignPerf, teamTasks, projectStatus] = await Promise.all([
    db
      .select({ category: s.expenses.category, v: sum(s.expenses.amount) })
      .from(s.expenses)
      .where(sql`substr(${s.expenses.date},1,4) = ${year}`)
      .groupBy(s.expenses.category)
      .orderBy(desc(sql`2`)),
    db
      .select({ client: s.clients.name, v: sum(s.payments.amount) })
      .from(s.payments)
      .innerJoin(s.invoices, eq(s.invoices.id, s.payments.invoiceId))
      .innerJoin(s.clients, eq(s.clients.id, s.invoices.clientId))
      .where(sql`substr(${s.payments.date},1,4) = ${year}`)
      .groupBy(s.clients.id)
      .orderBy(desc(sql`2`))
      .limit(8),
    db
      .select({
        name: s.campaigns.name,
        client: s.clients.name,
        platform: s.campaigns.platform,
        spent: s.campaigns.spent,
        leads: s.campaigns.leadsCount,
        clicks: s.campaigns.clicks,
        impressions: s.campaigns.impressions,
        conversions: s.campaigns.conversions,
      })
      .from(s.campaigns)
      .leftJoin(s.clients, eq(s.clients.id, s.campaigns.clientId))
      .orderBy(desc(s.campaigns.spent))
      .limit(10),
    db
      .select({
        name: s.employees.name,
        total: sql<number>`count(${s.tasks.id})`,
        done: sql<number>`sum(case when ${s.tasks.status} = 'done' then 1 else 0 end)`,
        overdue: sql<number>`sum(case when ${s.tasks.status} != 'done' and ${s.tasks.dueDate} < ${localDate()} then 1 else 0 end)`,
      })
      .from(s.employees)
      .innerJoin(s.tasks, eq(s.tasks.assigneeId, s.employees.id))
      .groupBy(s.employees.id)
      .orderBy(desc(sql`2`)),
    db.select({ status: s.projects.status, c: sql<number>`count(*)` }).from(s.projects).groupBy(s.projects.status),
  ]);
  const series = await financeSummary(12);
  return {
    series,
    expByCat: expByCat.map((r) => ({ category: r.category, value: Number(r.v) })),
    topClients: topClients.map((r) => ({ client: r.client, value: Number(r.v) })),
    campaignPerf,
    teamTasks: teamTasks.map((r) => ({ name: r.name, total: Number(r.total), done: Number(r.done), overdue: Number(r.overdue) })),
    projectStatus: projectStatus.map((r) => ({ status: r.status, count: Number(r.c) })),
  };
}
