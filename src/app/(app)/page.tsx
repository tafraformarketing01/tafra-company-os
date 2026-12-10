import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { dashboardData } from "@/server/services/reports";
import { ENTITIES, ENTITY_KEYS, canRead, optionColor, optionLabel } from "@/lib/entities";
import { date, money, today } from "@/lib/format";
import { APP_TZ } from "@/lib/time";
import { Badge, BarChart, Empty, Kpi, Section } from "@/components/ui";

export const metadata = { title: "لوحة التحكم" };

const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const ACTIONS: Record<string, string> = { create: "أضاف", update: "عدّل", delete: "حذف" };

export default async function Dashboard() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const finance = ["admin", "manager", "accountant"].includes(user.role);
  const sales = ["admin", "manager", "sales"].includes(user.role);
  const readable = ENTITY_KEYS.filter((k) => canRead(user.role, ENTITIES[k]) && !(ENTITIES[k].ownFor ?? []).includes(user.role));
  const d = await dashboardData({ employeeId: user.employeeId, finance, sales, ownOnly: user.role === "employee", readable });

  const stageField = ENTITIES.leads.fields.find((f) => f.key === "stage");
  const taskStatus = ENTITIES.tasks.fields.find((f) => f.key === "status");
  const taskPriority = ENTITIES.tasks.fields.find((f) => f.key === "priority");
  const platformField = ENTITIES.content.fields.find((f) => f.key === "platform");
  const hour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "Africa/Cairo" }));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">{hour < 12 ? "صباح الخير" : "مساء الخير"}،</p>
          <h1 className="text-2xl font-bold">{user.name}</h1>
        </div>
        <p className="text-sm text-slate-500">{date(today())}</p>
      </header>

      {d.finance && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Kpi label="التحصيل هذا الشهر" value={d.finance.collectedMonth} isMoney tone="good" />
          <Kpi label="المصروفات هذا الشهر" value={d.finance.expensesMonth} isMoney hint="شاملة الرواتب المصروفة" />
          <Kpi label="صافي الربح هذا الشهر" value={d.finance.profitMonth} isMoney tone={d.finance.profitMonth >= 0 ? "good" : "bad"} />
          <Kpi label="مستحقات لدى العملاء" value={d.finance.receivables} isMoney tone="brand" />
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        <Kpi label="عملاء نشطين" value={d.counts.clientsActive} />
        <Kpi label="مشروعات جارية" value={d.counts.projectsActive} />
        <Kpi label="مهام متأخرة" value={d.counts.tasksOverdue} tone={d.counts.tasksOverdue ? "bad" : "default"} />
        <Kpi label="محتوى خلال 7 أيام" value={d.counts.contentWeek} />
        <Kpi label="حملات شغالة" value={d.counts.campaignsActive} hint={finance ? `مصروف ${money(d.counts.campaignsSpent)}` : undefined} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        {d.finance && (
          <Section title="الإيرادات مقابل المصروفات (آخر 6 شهور)" className="xl:col-span-2">
            <BarChart
              series={[
                { name: "التحصيل", color: "#ff5a1f" },
                { name: "المصروفات", color: "#2a2e44" },
              ]}
              data={d.finance.series.map((m) => ({ label: MONTHS[Number(m.month.slice(5)) - 1], values: [m.revenue, m.expenses] }))}
            />
          </Section>
        )}

        {d.sales && (
          <Section title="خط المبيعات" action={<Link href="/m/leads" className="text-xs font-semibold text-brand">عرض الكل</Link>}>
            <div className="mb-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-paper p-3">
                <p className="text-xs text-slate-500">قيمة الفرص المفتوحة</p>
                <p className="mt-1 font-bold">{money(d.sales.pipelineValue)}</p>
              </div>
              <div className="rounded-xl bg-paper p-3">
                <p className="text-xs text-slate-500">عقود جديدة هذا الشهر</p>
                <p className="mt-1 font-bold">{d.sales.newContractsMonth} · {money(d.sales.newContractsValue)}</p>
              </div>
            </div>
            <ul className="space-y-2">
              {stageField?.options?.map((o) => {
                const s = d.sales!.byStage.find((x) => x.stage === o.value);
                return (
                  <li key={o.value} className="flex items-center justify-between text-sm">
                    <Badge color={o.color}>{o.label}</Badge>
                    <span className="text-slate-600">{s?.count ?? 0} · {money(s?.value ?? 0)}</span>
                  </li>
                );
              })}
            </ul>
          </Section>
        )}

        <Section title="مهامي المفتوحة" action={<Link href="/m/tasks" className="text-xs font-semibold text-brand">كل المهام</Link>}>
          {d.myTasks.length ? (
            <ul className="divide-y divide-line">
              {d.myTasks.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{t.title}</p>
                    <p className="text-xs text-slate-400">{date(t.dueDate)}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Badge color={optionColor(taskPriority, t.priority)}>{optionLabel(taskPriority, t.priority)}</Badge>
                    <Badge color={optionColor(taskStatus, t.status)}>{optionLabel(taskStatus, t.status)}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>{user.employeeId ? "لا توجد مهام مفتوحة 🎉" : "حسابك غير مرتبط بملف موظف"}</Empty>
          )}
        </Section>

        <Section title="المحتوى القادم" action={<Link href="/m/content" className="text-xs font-semibold text-brand">خطة المحتوى</Link>}>
          {d.upcomingContent.length ? (
            <ul className="divide-y divide-line">
              {d.upcomingContent.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{c.title}</p>
                    <p className="text-xs text-slate-400">{c.client ?? "—"} · {optionLabel(platformField, c.platform)}</p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-500">{date(c.publishDate)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>لا يوجد محتوى مجدول</Empty>
          )}
        </Section>

        {d.finance && (
          <Section title="فواتير متأخرة السداد" action={<Link href="/m/invoices?status=overdue" className="text-xs font-semibold text-brand">الفواتير</Link>}>
            {d.finance.overdue.length ? (
              <ul className="divide-y divide-line">
                {d.finance.overdue.map((i) => (
                  <li key={i.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <p className="font-medium">{i.number} · {i.client}</p>
                      <p className="text-xs text-red-600">استحقاق {date(i.due)}</p>
                    </div>
                    <span className="font-semibold">{money(i.remaining)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>لا توجد فواتير متأخرة</Empty>
            )}
          </Section>
        )}

        <Section title="آخر النشاطات">
          {d.activity.length ? (
            <ul className="space-y-3">
              {d.activity.map((a) => (
                <li key={a.id} className="text-sm">
                  <span className="font-semibold">{a.userName}</span> {ACTIONS[a.action] ?? a.action} {a.summary}
                  <p className="text-xs text-slate-400">{new Date(a.createdAt + "Z").toLocaleString("ar-EG-u-nu-latn", { dateStyle: "medium", timeStyle: "short", timeZone: APP_TZ })}</p>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>لا يوجد نشاط بعد</Empty>
          )}
        </Section>
      </div>
    </div>
  );
}
