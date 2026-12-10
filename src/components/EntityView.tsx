"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ENTITIES, optionColor, optionLabel, type EntityKey, type Field, type Role } from "@/lib/entities";
import { date, money, num, thisMonth } from "@/lib/format";
import { Badge, DOT, Empty } from "./ui";

type Row = Record<string, unknown> & { id: number };
type Lookups = Record<string, Record<number, string>>;
type ListResponse = { rows: Row[]; total: number; page: number; pageSize: number; lookups: Lookups };
type ApiError = { code: string; message: string; fields?: Record<string, string> };

// ---------- relation options (cached per page load) ----------
const optionCache = new Map<string, Promise<{ id: number; label: string }[]>>();
function loadOptions(entity: string) {
  if (!optionCache.has(entity)) {
    optionCache.set(
      entity,
      fetch(`/api/options/${entity}`)
        .then((r) => (r.ok ? r.json() : { options: [] }))
        .then((j) => j.options as { id: number; label: string }[]),
    );
  }
  return optionCache.get(entity)!;
}
function useOptions(entity?: string) {
  const [opts, setOpts] = useState<{ id: number; label: string }[] | null>(null);
  useEffect(() => {
    if (!entity) return;
    let alive = true;
    loadOptions(entity).then((o) => alive && setOpts(o));
    return () => {
      alive = false;
    };
  }, [entity]);
  return opts;
}

function useDebounced<T>(v: T, ms = 300) {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
}

function Cell({ f, row, lookups }: { f: Field; row: Row; lookups: Lookups }) {
  const v = row[f.key];
  switch (f.type) {
    case "select":
      return v ? <Badge color={optionColor(f, v)}>{optionLabel(f, v)}</Badge> : <span className="text-slate-300">—</span>;
    case "relation":
      return <span>{typeof v === "number" ? lookups[f.key]?.[v] ?? `#${v}` : "—"}</span>;
    case "money":
      return <span className="font-medium">{money(v)}</span>;
    case "percent":
      return f.key === "progress" ? (
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-20 rounded-full bg-paper">
            <div className="h-1.5 rounded-full bg-brand" style={{ width: `${Math.min(100, Number(v ?? 0))}%` }} />
          </div>
          <span className="text-xs text-slate-500">{num(v)}%</span>
        </div>
      ) : (
        <span>{num(v)}%</span>
      );
    case "number":
      return <span>{num(v)}</span>;
    case "date":
    case "month":
      return <span className="text-slate-600">{date(v)}</span>;
    case "boolean":
      return v ? <Badge color="green">نعم</Badge> : <Badge>لا</Badge>;
    case "phone":
    case "email":
      return <span dir="ltr">{String(v ?? "—")}</span>;
    default:
      return <span className="block max-w-xs truncate">{v ? String(v) : "—"}</span>;
  }
}

export default function EntityView({
  entityKey,
  writable,
  role,
  initialFilters,
}: {
  entityKey: EntityKey;
  writable: boolean;
  role: Role;
  initialFilters: Record<string, string>;
}) {
  const e = ENTITIES[entityKey];
  const statusField = e.fields.find((f) => f.key === e.statusField);
  const listFields = e.fields.filter((f) => f.list);

  const [view, setView] = useState<"table" | "kanban">(e.kanban && entityKey !== "projects" ? "kanban" : "table");
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [status, setStatus] = useState(initialFilters.status ?? "");
  const [filters, setFilters] = useState(() => {
    const f = { ...initialFilters };
    delete f.status;
    return f;
  });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const reqId = useRef(0);

  const pageSize = view === "kanban" ? 200 : 25;

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    const sp = new URLSearchParams({ page: String(page), pageSize: String(pageSize), ...filters });
    if (dq) sp.set("q", dq);
    if (status && view === "table") sp.set("status", status);
    try {
      const res = await fetch(`/api/e/${entityKey}?${sp}`);
      const j = await res.json();
      if (id !== reqId.current) return;
      if (!res.ok) throw new Error(j?.error?.message ?? "تعذر تحميل البيانات");
      setData(j);
    } catch (err) {
      if (id === reqId.current) setError((err as Error).message);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [entityKey, page, pageSize, filters, dq, status, view]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => setPage(1), [dq, status, view, filters]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const totals = useMemo(() => {
    if (!data?.rows.length) return null;
    const moneyCols = listFields.filter((f) => f.type === "money");
    if (!moneyCols.length) return null;
    return Object.fromEntries(moneyCols.map((f) => [f.key, data.rows.reduce((a, r) => a + Number(r[f.key] ?? 0), 0)]));
  }, [data, listFields]);

  async function moveCard(row: Row, to: string) {
    if (!statusField || row[statusField.key] === to) return;
    const prev = data;
    setData((d) => d && { ...d, rows: d.rows.map((r) => (r.id === row.id ? { ...r, [statusField.key]: to } : r)) });
    const res = await fetch(`/api/e/${entityKey}/${row.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ [statusField.key]: to }),
    });
    if (!res.ok) {
      setData(prev); // rollback
      const j = await res.json().catch(() => null);
      setToast(j?.error?.message ?? "تعذر نقل البطاقة");
    } else {
      setToast("تم التحديث");
      if (["contracts", "payroll"].includes(entityKey)) load();
    }
  }

  const relationChips = Object.entries(filters).filter(([k]) => e.fields.some((f) => f.key === k));
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-xl shadow-sm ring-1 ring-line" aria-hidden>{e.icon}</span>
          <div>
            <h1 className="text-xl font-bold">{e.label}</h1>
            <p className="text-xs text-slate-500">{data ? `${num(data.total)} سجل` : "…"}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {entityKey === "payroll" && ["admin", "accountant"].includes(role) && <PayrollGenerator onDone={(m) => { setToast(m); load(); }} />}
          {writable && (
            <button className="btn-primary" onClick={() => setEditing("new")}>
              + إضافة {e.singular}
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={q}
          onChange={(ev) => setQ(ev.target.value)}
          placeholder={`بحث في ${e.label}…`}
          className="input max-w-xs"
          aria-label="بحث"
        />
        {statusField && view === "table" && (
          <select className="input w-auto" value={status} onChange={(ev) => setStatus(ev.target.value)} aria-label={statusField.label}>
            <option value="">كل {statusField.label === "الحالة" ? "الحالات" : statusField.label}</option>
            {statusField.options?.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        )}
        {relationChips.map(([k, v]) => {
          const f = e.fields.find((x) => x.key === k)!;
          return (
            <button key={k} onClick={() => setFilters((p) => { const n = { ...p }; delete n[k]; return n; })} className="rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
              {f.label}: {f.type === "relation" ? data?.lookups[k]?.[Number(v)] ?? `#${v}` : optionLabel(f, v)} ✕
            </button>
          );
        })}
        {e.kanban && (
          <div className="ms-auto flex rounded-xl border border-line bg-white p-1" role="tablist">
            {(["kanban", "table"] as const).map((v) => (
              <button
                key={v}
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${view === v ? "bg-ink text-white" : "text-slate-500"}`}
              >
                {v === "kanban" ? "لوحة" : "جدول"}
              </button>
            ))}
          </div>
        )}
      </div>

      {error ? (
        <div className="card p-8 text-center">
          <p className="text-red-600">{error}</p>
          <button className="btn-ghost mt-3" onClick={load}>إعادة المحاولة</button>
        </div>
      ) : view === "kanban" && statusField ? (
        <Kanban e={e.key} statusField={statusField} rows={data?.rows ?? []} lookups={data?.lookups ?? {}} loading={loading && !data} writable={writable} onOpen={setEditing} onMove={moveCard} />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-line bg-paper/60">
                <tr>{listFields.map((f) => <th key={f.key} className="th">{f.label}</th>)}</tr>
              </thead>
              <tbody className={`divide-y divide-line ${loading ? "opacity-50" : ""}`}>
                {!data && loading
                  ? Array.from({ length: 6 }).map((_, i) => (
                      <tr key={i}>{listFields.map((f) => <td key={f.key} className="td"><div className="h-4 w-24 animate-pulse rounded bg-paper" /></td>)}</tr>
                    ))
                  : data?.rows.map((r) => (
                      <tr
                        key={r.id}
                        onClick={() => setEditing(r)}
                        onKeyDown={(ev) => ev.key === "Enter" && setEditing(r)}
                        tabIndex={0}
                        className="cursor-pointer hover:bg-paper/60 focus:bg-paper"
                      >
                        {listFields.map((f) => (
                          <td key={f.key} className="td"><Cell f={f} row={r} lookups={data.lookups} /></td>
                        ))}
                      </tr>
                    ))}
              </tbody>
              {totals && (
                <tfoot className="border-t border-line bg-paper/60 text-sm font-semibold">
                  <tr>
                    {listFields.map((f, i) => (
                      <td key={f.key} className="td">{f.key in totals ? money(totals[f.key]) : i === 0 ? "إجمالي الصفحة" : ""}</td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          {data && !data.rows.length && <Empty>{dq || status ? "لا توجد نتائج مطابقة" : `لا يوجد ${e.label} بعد`}</Empty>}
          {data && pages > 1 && (
            <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm">
              <span className="text-slate-500">صفحة {page} من {pages}</span>
              <div className="flex gap-2">
                <button className="btn-ghost py-1" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>السابق</button>
                <button className="btn-ghost py-1" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>التالي</button>
              </div>
            </div>
          )}
        </div>
      )}

      {editing && (
        <RecordForm
          entityKey={entityKey}
          row={editing === "new" ? null : editing}
          writable={writable}
          defaults={filters}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            setEditing(null);
            setToast(msg);
            load();
          }}
        />
      )}

      {toast && (
        <div role="status" className="fixed inset-x-0 bottom-6 z-50 mx-auto w-fit rounded-xl bg-ink px-4 py-2 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

// ---------- Kanban ----------
function Kanban({
  e,
  statusField,
  rows,
  lookups,
  loading,
  writable,
  onOpen,
  onMove,
}: {
  e: EntityKey;
  statusField: Field;
  rows: Row[];
  lookups: Lookups;
  loading: boolean;
  writable: boolean;
  onOpen: (r: Row) => void;
  onMove: (r: Row, to: string) => void;
}) {
  const ent = ENTITIES[e];
  const [over, setOver] = useState<string | null>(null);
  const dragged = useRef<Row | null>(null);
  const meta = ent.fields.filter((f) => f.list && f.key !== ent.titleField && f.key !== statusField.key).slice(0, 3);

  return (
    <div className="relative flex gap-4 overflow-x-auto pb-4">
      {statusField.options?.map((col) => {
        const items = rows.filter((r) => r[statusField.key] === col.value);
        const sumValue = items.reduce((a, r) => a + Number(r.value ?? 0), 0);
        return (
          <section
            key={col.value}
            aria-label={col.label}
            onDragOver={(ev) => {
              if (!writable) return;
              ev.preventDefault();
              setOver(col.value);
            }}
            onDragLeave={() => setOver(null)}
            onDrop={() => {
              setOver(null);
              if (dragged.current) onMove(dragged.current, col.value);
              dragged.current = null;
            }}
            className={`flex w-72 shrink-0 flex-col rounded-2xl p-2 transition ${over === col.value ? "bg-brand-soft" : "bg-[#eeece6]"}`}
          >
            <header className="flex items-center justify-between px-2 py-2">
              <span className="flex items-center gap-2 text-sm font-bold">
                <span className={`h-2 w-2 rounded-full ${DOT[col.color ?? "slate"]}`} />
                {col.label}
                <span className="text-xs font-normal text-slate-500">{items.length}</span>
              </span>
              {e === "leads" && <span className="text-[11px] text-slate-500">{money(sumValue)}</span>}
            </header>
            <div className="flex min-h-24 flex-col gap-2">
              {loading && <div className="h-20 animate-pulse rounded-xl bg-white/60" />}
              {items.map((r) => (
                <article
                  key={r.id}
                  draggable={writable}
                  onDragStart={() => (dragged.current = r)}
                  onClick={() => onOpen(r)}
                  onKeyDown={(ev) => ev.key === "Enter" && onOpen(r)}
                  tabIndex={0}
                  className="relative cursor-pointer rounded-xl bg-white p-3 shadow-sm ring-1 ring-line hover:ring-brand/40"
                >
                  <p className="text-sm font-semibold">{String(r[ent.titleField] ?? `#${r.id}`)}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    {meta
                      .filter((f) => r[f.key] !== null && r[f.key] !== undefined && r[f.key] !== "")
                      .map((f) => (
                        <span key={f.key}><Cell f={f} row={r} lookups={lookups} /></span>
                      ))}
                  </div>
                  {writable && (
                    <label className="mt-2 block sm:hidden">
                      <span className="sr-only">نقل إلى</span>
                      <select
                        className="input py-1 text-xs"
                        value={String(r[statusField.key])}
                        onClick={(ev) => ev.stopPropagation()}
                        onChange={(ev) => onMove(r, ev.target.value)}
                      >
                        {statusField.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </label>
                  )}
                </article>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

// ---------- Form ----------
function FieldInput({ f, value, onChange, disabled, error }: { f: Field; value: unknown; onChange: (v: unknown) => void; disabled: boolean; error?: string }) {
  const opts = useOptions(f.type === "relation" ? f.relation : undefined);
  const id = `f-${f.key}`;
  const common = { id, disabled: disabled || f.readOnly, "aria-invalid": !!error, "aria-describedby": error ? `${id}-err` : undefined };
  const str = value === null || value === undefined ? "" : String(value);
  let input: React.ReactNode;
  switch (f.type) {
    case "textarea":
      input = <textarea {...common} rows={3} className="input" value={str} onChange={(ev) => onChange(ev.target.value)} />;
      break;
    case "select":
      input = (
        <select {...common} className="input" value={str} onChange={(ev) => onChange(ev.target.value)}>
          {!f.required && <option value="">—</option>}
          {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
      break;
    case "relation":
      input = (
        <select {...common} className="input" value={str} onChange={(ev) => onChange(ev.target.value ? Number(ev.target.value) : null)}>
          <option value="">{opts ? "— اختر —" : "جاري التحميل…"}</option>
          {opts?.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      );
      break;
    case "boolean":
      input = (
        <label className="flex items-center gap-2 text-sm">
          <input {...common} type="checkbox" className="h-4 w-4 accent-[#ff5a1f]" checked={!!value} onChange={(ev) => onChange(ev.target.checked)} />
          {f.label}
        </label>
      );
      break;
    case "money":
    case "number":
    case "percent":
      input = (
        <input {...common} type="number" inputMode="decimal" step="any" min={f.min} max={f.max} dir="ltr" className="input text-left" value={str} onChange={(ev) => onChange(ev.target.value)} />
      );
      break;
    default:
      input = (
        <input
          {...common}
          type={f.type === "phone" ? "tel" : f.type}
          dir={["email", "phone", "password"].includes(f.type) ? "ltr" : undefined}
          autoComplete={f.type === "password" ? "new-password" : undefined}
          placeholder={f.type === "password" ? "اتركها فارغة للإبقاء على الحالية" : undefined}
          className="input"
          value={str}
          onChange={(ev) => onChange(ev.target.value)}
        />
      );
  }
  return (
    <div className={f.type === "textarea" ? "sm:col-span-2" : ""}>
      {f.type !== "boolean" && (
        <label htmlFor={id} className="label">
          {f.label} {f.required && <span className="text-brand">*</span>} {f.readOnly && <span className="font-normal text-slate-400">(تلقائي)</span>}
        </label>
      )}
      {input}
      {error && <p id={`${id}-err`} className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

function RecordForm({
  entityKey,
  row,
  writable,
  defaults,
  onClose,
  onSaved,
}: {
  entityKey: EntityKey;
  row: Row | null;
  writable: boolean;
  defaults: Record<string, string>;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const e = ENTITIES[entityKey];
  const [values, setValues] = useState<Record<string, unknown>>(() => {
    if (row) return { ...row };
    const v: Record<string, unknown> = {};
    for (const f of e.fields) {
      if (f.default !== undefined) v[f.key] = f.default;
      if (f.type === "date" && ["issueDate", "date"].includes(f.key)) v[f.key] = new Date().toISOString().slice(0, 10);
      if (f.type === "month") v[f.key] = thisMonth();
      if (defaults[f.key]) v[f.key] = f.type === "relation" ? Number(defaults[f.key]) : defaults[f.key];
    }
    return v;
  });
  const [err, setErr] = useState<ApiError | null>(null);
  const [pending, setPending] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    dialog.current?.querySelector<HTMLElement>("input,select,textarea")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setPending(true);
    setErr(null);
    const body: Record<string, unknown> = {};
    for (const f of e.fields) if (!f.readOnly && f.key in values) body[f.key] = values[f.key];
    if (row && !body.password) delete body.password;
    const res = await fetch(row ? `/api/e/${entityKey}/${row.id}` : `/api/e/${entityKey}`, {
      method: row ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    setPending(false);
    if (res.ok) onSaved(row ? "تم حفظ التعديلات" : `تمت إضافة ${e.singular}`);
    else setErr((await res.json().catch(() => null))?.error ?? { code: "x", message: "تعذر الحفظ" });
  }

  async function remove() {
    if (!row || !confirm(`حذف ${e.singular} نهائيًا؟ لا يمكن التراجع.`)) return;
    setPending(true);
    const res = await fetch(`/api/e/${entityKey}/${row.id}`, { method: "DELETE" });
    setPending(false);
    if (res.ok) onSaved("تم الحذف");
    else setErr((await res.json().catch(() => null))?.error ?? { code: "x", message: "تعذر الحذف" });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onMouseDown={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="form-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 id="form-title" className="text-lg font-bold">
            {row ? (writable ? `تعديل ${e.singular}` : `تفاصيل ${e.singular}`) : `إضافة ${e.singular}`}
          </h2>
          <button onClick={onClose} className="rounded-lg px-2 text-xl text-slate-400 hover:text-ink" aria-label="إغلاق">✕</button>
        </div>
        <form onSubmit={submit} noValidate>
          <fieldset disabled={!writable || pending} className="grid gap-4 sm:grid-cols-2">
            {e.fields
              .filter((f) => !f.hidden && !(f.readOnly && !row))
              .map((f) => (
                <FieldInput
                  key={f.key}
                  f={f}
                  value={values[f.key]}
                  disabled={!writable}
                  error={err?.fields?.[f.key]}
                  onChange={(v) => setValues((p) => ({ ...p, [f.key]: v }))}
                />
              ))}
          </fieldset>
          {err && !err.fields && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{err.message}</p>}
          {err?.fields && <p role="alert" className="mt-4 text-sm text-red-600">راجع الحقول المظللة</p>}
          {entityKey === "contracts" && <p className="mt-4 text-xs text-slate-500">💡 عند تفعيل العقد (ساري) تُحسب عمولة موظف المبيعات تلقائيًا حسب نسبته.</p>}
          {entityKey === "payments" && <p className="mt-4 text-xs text-slate-500">💡 يتم تحديث المدفوع وحالة الفاتورة تلقائيًا.</p>}
          <div className="mt-6 flex items-center justify-between gap-2">
            {row && writable ? <button type="button" className="btn-danger" onClick={remove} disabled={pending}>حذف</button> : <span />}
            <div className="flex gap-2">
              <button type="button" className="btn-ghost" onClick={onClose}>إلغاء</button>
              {writable && <button className="btn-primary" disabled={pending}>{pending ? "جاري الحفظ…" : "حفظ"}</button>}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function PayrollGenerator({ onDone }: { onDone: (msg: string) => void }) {
  const [month, setMonth] = useState(thisMonth());
  const [pending, setPending] = useState(false);
  async function run() {
    setPending(true);
    const res = await fetch("/api/payroll/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ month }) });
    const j = await res.json().catch(() => null);
    setPending(false);
    onDone(res.ok ? `تم إنشاء ${j.created} مسير راتب (${j.skipped} موجود مسبقًا)` : j?.error?.message ?? "تعذر التوليد");
  }
  return (
    <div className="flex items-center gap-2 rounded-xl border border-line bg-white p-1 ps-3">
      <label htmlFor="pmonth" className="text-xs text-slate-500">مسير شهر</label>
      <input id="pmonth" type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="rounded-lg px-2 py-1 text-sm" dir="ltr" />
      <button className="btn-ghost py-1.5" onClick={run} disabled={pending}>{pending ? "…" : "توليد الرواتب"}</button>
    </div>
  );
}
