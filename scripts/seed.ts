/**
 * Demo data for TAFRA Company OS.
 *   npm run db:seed            -> seeds only if the database is empty
 *   npm run db:seed -- --reset -> wipes business data and reseeds
 */
import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import { db, schema as s } from "../src/server/db";
import { addDays, localMonth } from "../src/lib/time";
import { commissionAmount, invoiceStatus, invoiceTotal, payrollNet } from "../src/server/services/calc";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@tafra.com";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "Tafra@2026";
const DEMO_PASSWORD = "Tafra@2026";

// deterministic pseudo-random
let seed = 42;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const int = (a: number, b: number) => Math.floor(a + rnd() * (b - a + 1));
const day = (offset: number) => addDays(offset);
const monthOf = (offset: number) => {
  const [y, m] = localMonth().split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + offset, 1)).toISOString().slice(0, 7);
};
const dayInMonth = (m: string, d: number) => `${m}-${String(Math.min(28, d)).padStart(2, "0")}`;

async function main() {
  const reset = process.argv.includes("--reset");
  const [{ c }] = await db.select({ c: sql<number>`count(*)` }).from(s.users);
  if (Number(c) > 0 && !reset) {
    console.log("Database already has data — skipping. Use `npm run db:seed -- --reset` to reseed.");
    return;
  }
  if (reset) {
    for (const t of [s.activityLog, s.payments, s.invoices, s.commissions, s.payroll, s.contentItems, s.tasks, s.campaigns, s.projects, s.contracts, s.leads, s.clients, s.expenses, s.users, s.employees]) {
      await db.delete(t);
    }
    await db.run(sql`delete from sqlite_sequence`).catch(() => {});
  }

  const adminHash = await bcrypt.hash(ADMIN_PASSWORD, 12);

  // ---------- employees ----------
  const empData = [
    { name: "أحمد سامي", jobTitle: "المدير التنفيذي", department: "management", baseSalary: 45000, allowances: 5000, commissionRate: 0 },
    { name: "منة الله حسن", jobTitle: "مديرة الحسابات", department: "management", baseSalary: 28000, allowances: 2000, commissionRate: 0 },
    { name: "كريم عادل", jobTitle: "مسؤول مبيعات أول", department: "sales", baseSalary: 15000, allowances: 1500, commissionRate: 5 },
    { name: "سارة محمود", jobTitle: "مسؤولة مبيعات", department: "sales", baseSalary: 12000, allowances: 1000, commissionRate: 5 },
    { name: "محمد طارق", jobTitle: "محاسب", department: "accounts", baseSalary: 14000, allowances: 1000, commissionRate: 0 },
    { name: "يوسف إبراهيم", jobTitle: "ميديا باير", department: "media_buying", baseSalary: 18000, allowances: 1500, commissionRate: 0 },
    { name: "نور الهدى علي", jobTitle: "كونتنت رايتر", department: "content", baseSalary: 11000, allowances: 800, commissionRate: 0 },
    { name: "عمر خالد", jobTitle: "جرافيك ديزاينر", department: "design", baseSalary: 13000, allowances: 800, commissionRate: 0 },
    { name: "ريم أشرف", jobTitle: "سوشيال ميديا سبيشاليست", department: "social", baseSalary: 12000, allowances: 800, commissionRate: 0 },
    { name: "حسام وليد", jobTitle: "مونتير / موشن جرافيك", department: "video", baseSalary: 14000, allowances: 800, commissionRate: 0 },
  ];
  const emps = await db
    .insert(s.employees)
    .values(empData.map((e, i) => ({ ...e, phone: `010${String(10000000 + i * 734521).slice(0, 8)}`, hireDate: day(-int(120, 900)), status: "active" })))
    .returning();
  const E = (i: number) => emps[i].id;

  // ---------- users ----------
  const demoHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  await db.insert(s.users).values([
    { name: emps[0].name, email: ADMIN_EMAIL, passwordHash: adminHash, role: "admin", employeeId: E(0) },
    { name: emps[1].name, email: "manager@tafra.com", passwordHash: demoHash, role: "manager", employeeId: E(1) },
    { name: emps[4].name, email: "accountant@tafra.com", passwordHash: demoHash, role: "accountant", employeeId: E(4) },
    { name: emps[2].name, email: "sales@tafra.com", passwordHash: demoHash, role: "sales", employeeId: E(2) },
    { name: emps[6].name, email: "employee@tafra.com", passwordHash: demoHash, role: "employee", employeeId: E(6) },
  ]);

  // ---------- clients ----------
  const clientData: [string, string, string][] = [
    ["م. هشام فؤاد", "أفورا للتطوير العقاري", "real_estate"],
    ["أ. دينا رأفت", "مطاعم بيت الشام", "restaurants"],
    ["د. وائل منصور", "عيادات سمايل دنتال", "medical"],
    ["أ. شريف جمال", "أكاديمية المستقبل", "education"],
    ["أ. لمياء صبري", "لومي فاشون", "fashion"],
    ["م. طارق عزت", "ريفيرا هايتس", "real_estate"],
    ["أ. أيمن رشدي", "كافيه بن وحكاية", "restaurants"],
    ["د. هالة شوقي", "مركز رويال للتجميل", "medical"],
    ["أ. باسم نبيل", "سوبر ماركت الخير", "retail"],
    ["أ. مروة عاطف", "تكنو سوليوشنز", "services"],
    ["م. عصام فاروق", "النخبة للمقاولات", "real_estate"],
    ["أ. سلمى يحيى", "بيبي كير", "retail"],
  ];
  const clients = await db
    .insert(s.clients)
    .values(
      clientData.map(([name, company, industry], i) => ({
        name,
        company,
        industry,
        phone: `012${String(20000000 + i * 913377).slice(0, 8)}`,
        email: `client${i + 1}@example.com`,
        source: pick(["referral", "ads", "social", "website", "cold"]),
        status: i < 9 ? "active" : i === 9 ? "prospect" : i === 10 ? "paused" : "churned",
        accountManagerId: pick([E(1), E(8), E(5)]),
      })),
    )
    .returning();
  const C = (i: number) => clients[i].id;

  // ---------- leads ----------
  const leadTitles = ["باقة سوشيال ميديا شهرية", "حملة إطلاق مشروع جديد", "تصوير فيديو إعلاني", "إدارة إعلانات ميتا", "هوية بصرية كاملة", "حملة رمضان", "تصميم موقع إلكتروني", "باقة محتوى + إعلانات", "SEO وتحسين ظهور", "تغطية فعالية"];
  const stages = ["new", "contacted", "meeting", "proposal", "negotiation", "won", "lost"];
  await db.insert(s.leads).values(
    Array.from({ length: 18 }, (_, i) => ({
      title: `${pick(leadTitles)} — ${pick(clientData)[1]}`,
      clientId: rnd() > 0.4 ? C(int(0, 11)) : null,
      contactName: pick(["أ. محمد", "أ. هبة", "م. علي", "د. رانيا", "أ. خالد"]),
      phone: `011${String(30000000 + i * 51113).slice(0, 8)}`,
      source: pick(["referral", "ads", "social", "website", "cold"]),
      stage: stages[i % stages.length],
      value: int(8, 120) * 1000,
      ownerId: i % 2 ? E(2) : E(3),
      expectedClose: day(int(-10, 45)),
    })),
  );

  // ---------- contracts ----------
  const contracts = await db
    .insert(s.contracts)
    .values(
      Array.from({ length: 10 }, (_, i) => {
        const startOffset = -int(10, 170);
        return {
          number: `TF-${new Date().getFullYear()}-${String(i + 1).padStart(3, "0")}`,
          title: pick(["إدارة سوشيال ميديا", "حملات إعلانية ممولة", "إنتاج فيديو", "هوية بصرية", "باقة تسويق متكاملة"]),
          clientId: C(i % 9),
          type: pick(["retainer", "retainer", "project", "campaign", "production"]),
          value: int(90, 360) * 1000,
          startDate: day(startOffset),
          endDate: day(startOffset + int(90, 365)),
          status: i < 7 ? "active" : i === 7 ? "draft" : "completed",
          salesEmployeeId: i % 2 ? E(2) : E(3),
        };
      }),
    )
    .returning();

  // commissions for active/completed contracts
  for (const ct of contracts.filter((x) => x.status !== "draft")) {
    const rate = 5;
    const month = ct.startDate!.slice(0, 7);
    const old = month < monthOf(0);
    await db.insert(s.commissions).values({
      employeeId: ct.salesEmployeeId!,
      contractId: ct.id,
      baseAmount: ct.value,
      rate,
      amount: commissionAmount(ct.value, rate),
      month,
      status: old ? "paid" : "approved",
      notes: `عمولة على العقد ${ct.number}`,
    });
  }

  // ---------- projects ----------
  const projNames = ["حملة إطلاق كمبوند ريفيرا", "إدارة صفحات بيت الشام", "تصوير منيو جديد", "حملة العودة للمدارس", "كوليكشن الصيف — لومي", "هوية بصرية تكنو سوليوشنز", "حملة سمايل دنتال", "محتوى رمضان — بن وحكاية"];
  const projStatus = ["in_progress", "in_progress", "completed", "in_progress", "planning", "on_hold", "in_progress", "completed"];
  const projects = await db
    .insert(s.projects)
    .values(
      projNames.map((name, i) => ({
        name,
        clientId: C([5, 1, 1, 3, 4, 9, 2, 6][i]),
        contractId: contracts[i % contracts.length].id,
        managerId: pick([E(1), E(5), E(8)]),
        status: projStatus[i],
        budget: int(20, 150) * 1000,
        startDate: day(-int(20, 90)),
        dueDate: day(int(-5, 60)),
        progress: projStatus[i] === "completed" ? 100 : projStatus[i] === "planning" ? 5 : int(20, 85),
      })),
    )
    .returning();

  // ---------- tasks ----------
  const taskTitles = ["كتابة كابشنات الأسبوع", "تصميم 6 بوستات", "مونتاج ريلز", "إعداد تقرير أداء الحملة", "اجتماع مع العميل", "تعديلات التصميم", "رفع الإعلانات وضبط الاستهداف", "جلسة تصوير", "مراجعة خطة المحتوى", "تحليل المنافسين"];
  const tStatus = ["todo", "in_progress", "review", "done"];
  await db.insert(s.tasks).values(
    Array.from({ length: 32 }, (_, i) => ({
      title: pick(taskTitles),
      projectId: projects[i % projects.length].id,
      assigneeId: E(pick([5, 6, 7, 8, 9, 6])),
      priority: pick(["low", "medium", "medium", "high", "urgent"]),
      status: tStatus[i % 4],
      dueDate: day(int(-6, 20)),
    })),
  );

  // ---------- content ----------
  const cStatus = ["idea", "writing", "design", "review", "approved", "scheduled", "published"];
  await db.insert(s.contentItems).values(
    Array.from({ length: 30 }, (_, i) => {
      const off = int(-10, 21);
      return {
        title: pick(["عرض الأسبوع", "نصيحة اليوم", "خلف الكواليس", "آراء العملاء", "إطلاق منتج", "مسابقة", "فيديو تعريفي", "إنفوجراف"]),
        clientId: C(int(0, 8)),
        projectId: rnd() > 0.5 ? projects[int(0, 7)].id : null,
        platform: pick(["instagram", "facebook", "tiktok", "linkedin", "x", "youtube"]),
        type: pick(["post", "carousel", "reel", "story", "video"]),
        status: off < 0 ? "published" : cStatus[i % 6],
        publishDate: day(off),
        assigneeId: E(pick([6, 7, 8, 9])),
        caption: "نص مبدئي للكابشن…",
      };
    }),
  );

  // ---------- campaigns ----------
  await db.insert(s.campaigns).values(
    Array.from({ length: 9 }, (_, i) => {
      const budget = int(15, 120) * 1000;
      const spent = Math.round(budget * (i < 5 ? 0.3 + rnd() * 0.6 : 1));
      const impressions = spent * int(6, 14);
      const clicks = Math.round(impressions * (0.008 + rnd() * 0.02));
      const leadsCount = Math.round(clicks * (0.03 + rnd() * 0.05));
      return {
        name: pick(["Lead Gen", "إطلاق", "Retargeting", "Awareness", "Messages"]) + ` — ${clientData[i][1]}`,
        clientId: C(i),
        platform: pick(["meta", "meta", "tiktok", "google", "snapchat"]),
        objective: pick(["leads", "messages", "awareness", "traffic", "sales"]),
        budget,
        spent,
        startDate: day(-int(5, 60)),
        endDate: day(int(5, 40)),
        status: i < 5 ? "active" : i < 7 ? "completed" : i === 7 ? "paused" : "draft",
        impressions,
        clicks,
        leadsCount,
        conversions: Math.round(leadsCount * 0.15),
      };
    }),
  );

  // ---------- invoices + payments (last 6 months) ----------
  let invNo = 1;
  const today = day(0);
  for (let m = -5; m <= 0; m++) {
    const month = monthOf(m);
    for (const ct of contracts.filter((x) => x.status !== "draft")) {
      if (rnd() < 0.25) continue;
      const amount = Math.round(ct.value / int(2, 4) / 100) * 100;
      const tax = Math.round(amount * 0.14);
      const total = invoiceTotal(amount, tax);
      const issueDate = dayInMonth(month, int(1, 10));
      const dueDate = dayInMonth(month, int(15, 28));
      const paidRatio = m < -1 ? (rnd() < 0.9 ? 1 : 0.5) : m === -1 ? pick([1, 0.5, 0]) : pick([1, 0, 0]);
      const [inv] = await db
        .insert(s.invoices)
        .values({
          number: `INV-${String(invNo++).padStart(4, "0")}`,
          clientId: ct.clientId,
          contractId: ct.id,
          issueDate,
          dueDate,
          amount,
          tax,
          total,
          status: "sent",
        })
        .returning();
      const paid = Math.round(total * paidRatio * 100) / 100;
      if (paid > 0) {
        await db.insert(s.payments).values({ invoiceId: inv.id, amount: paid, date: dayInMonth(month, int(12, 28)) > today ? today : dayInMonth(month, int(12, 28)), method: pick(["bank", "instapay", "cash", "check"]), reference: `TRX-${int(100000, 999999)}` });
      }
      await db
        .update(s.invoices)
        .set({ paidAmount: paid, status: invoiceStatus("sent", total, paid, dueDate, today) })
        .where(sql`${s.invoices.id} = ${inv.id}`);
    }

    // expenses
    const exp: { category: string; description: string; amount: number; vendor: string }[] = [
      { category: "rent", description: "إيجار المكتب", amount: 25000, vendor: "المالك" },
      { category: "utilities", description: "إنترنت وكهرباء", amount: int(3000, 4500), vendor: "WE / الكهرباء" },
      { category: "software", description: "اشتراكات Adobe و Canva و Meta Business", amount: int(6000, 9000), vendor: "Adobe" },
      { category: "freelancers", description: "فريلانسرز تصوير ومونتاج", amount: int(5000, 15000), vendor: "فريلانسرز" },
    ];
    if (rnd() > 0.5) exp.push({ category: "equipment", description: "معدات تصوير / أجهزة", amount: int(8000, 30000), vendor: "B.Tech" });
    await db.insert(s.expenses).values(exp.map((x) => ({ ...x, date: dayInMonth(month, int(1, 28)) > today ? today : dayInMonth(month, int(1, 28)), method: "bank" })));

    // payroll (paid for previous months)
    if (m < 0) {
      const comms = await db.select().from(s.commissions).where(sql`${s.commissions.month} = ${month}`);
      await db.insert(s.payroll).values(
        emps.map((e) => {
          const commissions = comms.filter((x) => x.employeeId === e.id).reduce((a, x) => a + x.amount, 0);
          const line = { employeeId: e.id, month, baseSalary: e.baseSalary, allowances: e.allowances, commissions, bonuses: rnd() > 0.85 ? 1000 : 0, deductions: rnd() > 0.9 ? 500 : 0, status: "paid" };
          return { ...line, net: payrollNet(line) };
        }),
      );
    }
  }

  console.log("✓ demo data seeded");
  console.log(`  admin:      ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
  console.log(`  manager:    manager@tafra.com / ${DEMO_PASSWORD}`);
  console.log(`  accountant: accountant@tafra.com / ${DEMO_PASSWORD}`);
  console.log(`  sales:      sales@tafra.com / ${DEMO_PASSWORD}`);
  console.log(`  employee:   employee@tafra.com / ${DEMO_PASSWORD}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
