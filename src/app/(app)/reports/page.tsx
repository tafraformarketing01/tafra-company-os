import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { reportsData } from "@/server/services/reports";
import { ENTITIES, optionLabel } from "@/lib/entities";
import { money, num } from "@/lib/format";
import { BarChart, Empty, HBar, Kpi, Section, Badge } from "@/components/ui";

export const metadata = { title: "التقارير" };
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

export default async function Reports({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!["admin", "manager", "accountant"].includes(user.role)) redirect("/");
  const { year: y } = await searchParams;
  const year = /^\d{4}$/.test(y ?? "") ? y! : String(new Date().getFullYear());
  const r = await reportsData(year);

  const totalRev = r.series.reduce((a, m) => a + m.revenue, 0);
  const totalExp = r.series.reduce((a, m) => a + m.expenses, 0);
  const totalSal = r.series.reduce((a, m) => a + m.salaries, 0);
  const catField = ENTITIES.expenses.fields.find((f) => f.key === "category");
  const platField = ENTITIES.campaigns.fields.find((f) => f.key === "platform");
  const projField = ENTITIES.projects.fields.find((f) => f.key === "status");

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">التقارير</h1>
          <p className="text-xs text-slate-500">الأداء المالي والتشغيلي — آخر 12 شهرًا</p>
        </div>
        <form className="flex items-center gap-2">
          <label htmlFor="year" className="text-xs text-slate-500">سنة تفاصيل المصروفات والعملاء</label>
          <input id="year" name="year" defaultValue={year} className="input w-24" dir="ltr" inputMode="numeric" />
          <button className="btn-ghost">عرض</button>
        </form>
      </header>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="إجمالي التحصيل (12 شهر)" value={totalRev} isMoney tone="good" />
        <Kpi label="إجمالي المصروفات (12 شهر)" value={totalExp} isMoney />
        <Kpi label="منها رواتب" value={totalSal} isMoney />
        <Kpi label="صافي الربح" value={totalRev - totalExp} isMoney tone={totalRev - totalExp >= 0 ? "good" : "bad"} hint={totalRev ? `هامش ${num(((totalRev - totalExp) / totalRev) * 100)}%` : undefined} />
      </div>

      <Section title="التدفق الشهري">
        <BarChart
          series={[
            { name: "التحصيل", color: "#ff5a1f" },
            { name: "المصروفات", color: "#2a2e44" },
          ]}
          data={r.series.map((m) => ({ label: MONTHS[Number(m.month.slice(5)) - 1].slice(0, 3), values: [m.revenue, m.expenses] }))}
        />
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-line"><tr><th className="th">الشهر</th><th className="th">التحصيل</th><th className="th">المصروفات</th><th className="th">الرواتب</th><th className="th">الصافي</th></tr></thead>
            <tbody className="divide-y divide-line">
              {r.series.map((m) => (
                <tr key={m.month}>
                  <td className="td">{MONTHS[Number(m.month.slice(5)) - 1]} {m.month.slice(0, 4)}</td>
                  <td className="td">{money(m.revenue)}</td>
                  <td className="td">{money(m.expenses)}</td>
                  <td className="td">{money(m.salaries)}</td>
                  <td className={`td font-semibold ${m.profit >= 0 ? "text-emerald-600" : "text-red-600"}`}>{money(m.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title={`أعلى العملاء تحصيلًا (${year})`}>
          <HBar items={r.topClients.map((c) => ({ label: c.client, value: c.value }))} />
        </Section>
        <Section title={`المصروفات حسب التصنيف (${year})`}>
          <HBar items={r.expByCat.map((c) => ({ label: optionLabel(catField, c.category), value: c.value }))} />
        </Section>
      </div>

      <Section title="أداء الحملات الإعلانية">
        {r.campaignPerf.length ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-line"><tr>{["الحملة", "العميل", "المنصة", "المصروف", "الظهور", "النقرات", "CTR", "Leads", "تكلفة الـLead"].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {r.campaignPerf.map((c, i) => (
                  <tr key={i}>
                    <td className="td font-medium">{c.name}</td>
                    <td className="td">{c.client ?? "—"}</td>
                    <td className="td">{optionLabel(platField, c.platform)}</td>
                    <td className="td">{money(c.spent)}</td>
                    <td className="td">{num(c.impressions)}</td>
                    <td className="td">{num(c.clicks)}</td>
                    <td className="td">{c.impressions ? `${num((c.clicks / c.impressions) * 100)}%` : "—"}</td>
                    <td className="td">{num(c.leads)}</td>
                    <td className="td">{c.leads ? money(c.spent / c.leads) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>لا توجد حملات</Empty>}
      </Section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="إنتاجية الفريق (المهام)" className="lg:col-span-2">
          {r.teamTasks.length ? (
            <table className="w-full">
              <thead className="border-b border-line"><tr><th className="th">الموظف</th><th className="th">الإجمالي</th><th className="th">المنجز</th><th className="th">متأخر</th><th className="th">نسبة الإنجاز</th></tr></thead>
              <tbody className="divide-y divide-line">
                {r.teamTasks.map((t) => (
                  <tr key={t.name}>
                    <td className="td font-medium">{t.name}</td>
                    <td className="td">{t.total}</td>
                    <td className="td">{t.done}</td>
                    <td className="td">{t.overdue ? <Badge color="red">{t.overdue}</Badge> : 0}</td>
                    <td className="td">{num((t.done / Math.max(1, t.total)) * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty>لا توجد مهام</Empty>}
        </Section>
        <Section title="حالة المشروعات">
          <HBar isMoney={false} items={r.projectStatus.map((p) => ({ label: optionLabel(projField, p.status), value: p.count }))} />
        </Section>
      </div>
    </div>
  );
}
