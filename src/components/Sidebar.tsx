"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ENTITIES, ENTITY_KEYS, GROUPS, ROLE_LABELS, canRead, type Role } from "@/lib/entities";

export default function Sidebar({ name, role }: { name: string; role: Role }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const financeRoles: Role[] = ["admin", "manager", "accountant"];

  const link = (href: string, label: string, icon: string) => {
    const active = href === "/" ? path === "/" : path.startsWith(href);
    return (
      <Link
        key={href}
        href={href}
        onClick={() => setOpen(false)}
        className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${active ? "bg-white/10 font-semibold text-white" : "text-white/60 hover:bg-white/5 hover:text-white"}`}
        aria-current={active ? "page" : undefined}
      >
        <span aria-hidden className="w-5 text-center">{icon}</span>
        {label}
      </Link>
    );
  };

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between bg-ink px-4 py-3 text-white lg:hidden">
        <div className="flex items-center gap-2">
          <img src="/logo.svg" alt="" className="h-8 w-8" />
          <span className="font-bold">TAFRA OS</span>
        </div>
        <button onClick={() => setOpen(!open)} className="rounded-lg px-3 py-1 text-xl" aria-label="القائمة" aria-expanded={open}>☰</button>
      </header>
      <aside
        className={`fixed inset-y-0 start-0 z-40 w-64 shrink-0 flex-col bg-ink text-white lg:sticky lg:top-0 lg:flex lg:h-screen ${open ? "flex" : "hidden"}`}
      >
        <div className="flex items-center gap-3 px-5 py-5">
          <img src="/logo.svg" alt="" className="h-9 w-9" />
          <div>
            <p className="font-bold leading-none">TAFRA</p>
            <p className="mt-1 text-[11px] text-white/50">Company OS</p>
          </div>
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4" aria-label="الأقسام">
          <div className="space-y-1">
            {link("/", "لوحة التحكم", "◧")}
            {financeRoles.includes(role) && link("/reports", "التقارير", "📊")}
          </div>
          {GROUPS.map((g) => {
            const items = ENTITY_KEYS.filter((k) => ENTITIES[k].group === g.key && canRead(role, ENTITIES[k]));
            if (!items.length) return null;
            return (
              <div key={g.key}>
                <p className="mb-1 px-3 text-[11px] font-semibold text-white/35">{g.label}</p>
                <div className="space-y-1">{items.map((k) => link(`/m/${k}`, ENTITIES[k].label, ENTITIES[k].icon))}</div>
              </div>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-4">
          <p className="truncate text-sm font-semibold">{name}</p>
          <p className="text-xs text-white/50">{ROLE_LABELS[role]}</p>
          <button onClick={logout} className="mt-3 text-xs text-white/60 hover:text-brand">تسجيل الخروج ←</button>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
    </>
  );
}
