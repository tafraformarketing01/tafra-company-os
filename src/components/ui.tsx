import { money, num } from "@/lib/format";

export const BADGE: Record<string, string> = {
  slate: "bg-slate-100 text-slate-700",
  blue: "bg-blue-50 text-blue-700",
  indigo: "bg-indigo-50 text-indigo-700",
  green: "bg-emerald-50 text-emerald-700",
  teal: "bg-teal-50 text-teal-700",
  amber: "bg-amber-50 text-amber-800",
  orange: "bg-orange-50 text-orange-700",
  red: "bg-red-50 text-red-700",
};
export const DOT: Record<string, string> = {
  slate: "bg-slate-400", blue: "bg-blue-500", indigo: "bg-indigo-500", green: "bg-emerald-500",
  teal: "bg-teal-500", amber: "bg-amber-500", orange: "bg-orange-500", red: "bg-red-500",
};

export function Badge({ color = "slate", children }: { color?: string; children: React.ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${BADGE[color] ?? BADGE.slate}`}>{children}</span>;
}

export function Kpi({ label, value, hint, tone = "default", isMoney }: { label: string; value: number; hint?: string; tone?: "default" | "brand" | "good" | "bad"; isMoney?: boolean }) {
  const toneCls = { default: "text-ink", brand: "text-brand", good: "text-emerald-600", bad: "text-red-600" }[tone];
  return (
    <div className="card p-5">
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className={`mt-2 text-2xl font-bold ${toneCls}`}>{isMoney ? money(value) : num(value)}</p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

export function Section({ title, action, children, className = "" }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-8 text-center text-sm text-slate-400">{children}</p>;
}

/** Grouped bar chart (pure SVG, no dependencies). */
export function BarChart({ data, series }: { data: { label: string; values: number[] }[]; series: { name: string; color: string }[] }) {
  const max = Math.max(1, ...data.flatMap((d) => d.values));
  const H = 180;
  return (
    <div>
      <div className="mb-3 flex gap-4 text-xs">
        {series.map((s) => (
          <span key={s.name} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} /> {s.name}
          </span>
        ))}
      </div>
      <div className="flex items-end gap-3" style={{ height: H + 24 }} role="img" aria-label="رسم بياني">
        {data.map((d) => (
          <div key={d.label} className="flex flex-1 flex-col items-center gap-1">
            <div className="flex w-full items-end justify-center gap-1" style={{ height: H }}>
              {d.values.map((v, i) => (
                <div
                  key={i}
                  title={`${series[i].name}: ${money(v)}`}
                  className="w-full max-w-6 rounded-t-md transition-all"
                  style={{ height: `${Math.max(2, (v / max) * H)}px`, background: series[i].color }}
                />
              ))}
            </div>
            <span className="text-[11px] text-slate-500">{d.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HBar({ items, isMoney = true }: { items: { label: string; value: number }[]; isMoney?: boolean }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <Empty>لا توجد بيانات</Empty>;
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.label}>
          <div className="mb-1 flex justify-between text-sm">
            <span>{i.label}</span>
            <span className="font-semibold">{isMoney ? money(i.value) : num(i.value)}</span>
          </div>
          <div className="h-2 rounded-full bg-paper">
            <div className="h-2 rounded-full bg-brand" style={{ width: `${(i.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
