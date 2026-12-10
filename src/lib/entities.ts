/**
 * Single source of truth for every business module in TAFRA Company OS.
 * Shared by the server (validation, access control, queries) and the client
 * (forms, tables, kanban boards). Adding a module = adding a table + an entry here.
 */

export const ROLES = ["admin", "manager", "accountant", "sales", "employee"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "مدير النظام",
  manager: "مدير",
  accountant: "محاسب",
  sales: "مبيعات",
  employee: "موظف",
};

export type Option = { value: string; label: string; color?: string };

export type FieldType =
  | "text"
  | "textarea"
  | "email"
  | "phone"
  | "number"
  | "money"
  | "percent"
  | "date"
  | "month"
  | "select"
  | "relation"
  | "password"
  | "boolean";

export type Field = {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: Option[];
  relation?: EntityKey;
  /** shown in the list table */
  list?: boolean;
  /** computed by the server; read-only in forms */
  readOnly?: boolean;
  /** hidden from forms (still returned by API) */
  hidden?: boolean;
  default?: string | number | boolean;
  min?: number;
  max?: number;
};

export type EntityKey =
  | "clients"
  | "leads"
  | "contracts"
  | "projects"
  | "tasks"
  | "content"
  | "campaigns"
  | "invoices"
  | "payments"
  | "expenses"
  | "employees"
  | "payroll"
  | "commissions"
  | "users";

export type Entity = {
  key: EntityKey;
  label: string;
  singular: string;
  icon: string;
  group: "crm" | "ops" | "marketing" | "finance" | "hr" | "system";
  /** column used to name a record in dropdowns and relations */
  titleField: string;
  searchFields: string[];
  /** select field used for filters, badges and the kanban board */
  statusField?: string;
  kanban?: boolean;
  /** date field used for the default sort (desc). Falls back to id. */
  sortField?: string;
  read: Role[];
  write: Role[];
  /** rows restricted to the current employee for these roles */
  ownField?: string;
  ownFor?: Role[];
  fields: Field[];
};

const ALL: Role[] = ["admin", "manager", "accountant", "sales", "employee"];
const MGMT: Role[] = ["admin", "manager"];
const FIN: Role[] = ["admin", "accountant"];

// ---------- option sets ----------
const o = (pairs: [string, string, string?][]): Option[] => pairs.map(([value, label, color]) => ({ value, label, color }));

export const PLATFORMS = o([
  ["facebook", "فيسبوك"],
  ["instagram", "إنستجرام"],
  ["tiktok", "تيك توك"],
  ["snapchat", "سناب شات"],
  ["x", "إكس"],
  ["linkedin", "لينكدإن"],
  ["youtube", "يوتيوب"],
  ["google", "جوجل"],
  ["meta", "ميتا (فيسبوك + إنستجرام)"],
  ["website", "الموقع"],
]);

const PAY_METHODS = o([
  ["cash", "نقدي"],
  ["bank", "تحويل بنكي"],
  ["instapay", "إنستاباي"],
  ["wallet", "محفظة إلكترونية"],
  ["check", "شيك"],
  ["card", "بطاقة"],
]);

const DEPARTMENTS = o([
  ["management", "الإدارة"],
  ["sales", "المبيعات"],
  ["accounts", "الحسابات"],
  ["media_buying", "الميديا باينج"],
  ["content", "المحتوى"],
  ["design", "التصميم"],
  ["video", "الفيديو والمونتاج"],
  ["social", "السوشيال ميديا"],
  ["operations", "التشغيل"],
]);

export const ENTITIES: Record<EntityKey, Entity> = {
  clients: {
    key: "clients",
    label: "العملاء",
    singular: "عميل",
    icon: "👥",
    group: "crm",
    titleField: "name",
    searchFields: ["name", "company", "phone", "email"],
    statusField: "status",
    read: ALL,
    write: ["admin", "manager", "sales"],
    fields: [
      { key: "name", label: "اسم العميل", type: "text", required: true, list: true },
      { key: "company", label: "الشركة / البراند", type: "text", list: true },
      { key: "phone", label: "الهاتف", type: "phone", list: true },
      { key: "email", label: "البريد الإلكتروني", type: "email" },
      {
        key: "industry",
        label: "القطاع",
        type: "select",
        list: true,
        options: o([
          ["real_estate", "عقارات"],
          ["restaurants", "مطاعم وكافيهات"],
          ["medical", "طبي"],
          ["education", "تعليم"],
          ["retail", "تجزئة"],
          ["fashion", "أزياء"],
          ["services", "خدمات"],
          ["other", "أخرى"],
        ]),
      },
      {
        key: "source",
        label: "المصدر",
        type: "select",
        options: o([
          ["referral", "ترشيح"],
          ["ads", "إعلانات"],
          ["social", "سوشيال ميديا"],
          ["website", "الموقع"],
          ["cold", "تواصل مباشر"],
          ["other", "أخرى"],
        ]),
      },
      {
        key: "status",
        label: "الحالة",
        type: "select",
        list: true,
        default: "active",
        options: o([
          ["prospect", "محتمل", "amber"],
          ["active", "نشط", "green"],
          ["paused", "متوقف", "slate"],
          ["churned", "منتهي", "red"],
        ]),
      },
      { key: "accountManagerId", label: "مدير الحساب", type: "relation", relation: "employees", list: true },
      { key: "notes", label: "ملاحظات", type: "textarea" },
    ],
  },

  leads: {
    key: "leads",
    label: "المبيعات (الفرص)",
    singular: "فرصة بيع",
    icon: "🎯",
    group: "crm",
    titleField: "title",
    searchFields: ["title", "contactName", "phone"],
    statusField: "stage",
    kanban: true,
    read: ["admin", "manager", "sales"],
    write: ["admin", "manager", "sales"],
    ownField: "ownerId",
    ownFor: ["sales"],
    fields: [
      { key: "title", label: "عنوان الفرصة", type: "text", required: true, list: true },
      { key: "clientId", label: "العميل", type: "relation", relation: "clients", list: true },
      { key: "contactName", label: "اسم جهة الاتصال", type: "text" },
      { key: "phone", label: "الهاتف", type: "phone" },
      {
        key: "source",
        label: "المصدر",
        type: "select",
        options: o([
          ["referral", "ترشيح"],
          ["ads", "إعلانات"],
          ["social", "سوشيال ميديا"],
          ["website", "الموقع"],
          ["cold", "تواصل مباشر"],
        ]),
      },
      {
        key: "stage",
        label: "المرحلة",
        type: "select",
        list: true,
        default: "new",
        options: o([
          ["new", "جديد", "slate"],
          ["contacted", "تم التواصل", "blue"],
          ["meeting", "اجتماع", "indigo"],
          ["proposal", "عرض سعر", "amber"],
          ["negotiation", "تفاوض", "orange"],
          ["won", "تم الإغلاق ✓", "green"],
          ["lost", "خسارة", "red"],
        ]),
      },
      { key: "value", label: "القيمة المتوقعة", type: "money", list: true, min: 0 },
      { key: "ownerId", label: "مسؤول المبيعات", type: "relation", relation: "employees", list: true },
      { key: "expectedClose", label: "تاريخ الإغلاق المتوقع", type: "date" },
      { key: "notes", label: "ملاحظات", type: "textarea" },
    ],
  },

  contracts: {
    key: "contracts",
    label: "التعاقدات",
    singular: "عقد",
    icon: "📄",
    group: "crm",
    titleField: "title",
    searchFields: ["number", "title"],
    statusField: "status",
    sortField: "startDate",
    read: ["admin", "manager", "accountant", "sales"],
    write: ["admin", "manager", "sales"],
    fields: [
      { key: "number", label: "رقم العقد", type: "text", required: true, list: true },
      { key: "title", label: "عنوان العقد", type: "text", required: true, list: true },
      { key: "clientId", label: "العميل", type: "relation", relation: "clients", required: true, list: true },
      {
        key: "type",
        label: "النوع",
        type: "select",
        default: "retainer",
        options: o([
          ["retainer", "اشتراك شهري"],
          ["project", "مشروع"],
          ["campaign", "حملة"],
          ["production", "إنتاج"],
        ]),
      },
      { key: "value", label: "قيمة العقد", type: "money", list: true, min: 0 },
      { key: "startDate", label: "تاريخ البداية", type: "date", list: true },
      { key: "endDate", label: "تاريخ النهاية", type: "date" },
      {
        key: "status",
        label: "الحالة",
        type: "select",
        list: true,
        default: "draft",
        options: o([
          ["draft", "مسودة", "slate"],
          ["active", "ساري", "green"],
          ["completed", "مكتمل", "blue"],
          ["cancelled", "ملغي", "red"],
        ]),
      },
      { key: "salesEmployeeId", label: "موظف المبيعات (للعمولة)", type: "relation", relation: "employees" },
      { key: "notes", label: "ملاحظات / بنود", type: "textarea" },
    ],
  },

  projects: {
    key: "projects",
    label: "المشروعات",
    singular: "مشروع",
    icon: "📁",
    group: "ops",
    titleField: "name",
    searchFields: ["name"],
    statusField: "status",
    kanban: true,
    read: ALL,
    write: MGMT,
    fields: [
      { key: "name", label: "اسم المشروع", type: "text", required: true, list: true },
      { key: "clientId", label: "العميل", type: "relation", relation: "clients", list: true },
      { key: "contractId", label: "العقد", type: "relation", relation: "contracts" },
      { key: "managerId", label: "مدير المشروع", type: "relation", relation: "employees", list: true },
      {
        key: "status",
        label: "الحالة",
        type: "select",
        list: true,
        default: "planning",
        options: o([
          ["planning", "تخطيط", "slate"],
          ["in_progress", "قيد التنفيذ", "blue"],
          ["on_hold", "معلق", "amber"],
          ["completed", "مكتمل", "green"],
          ["cancelled", "ملغي", "red"],
        ]),
      },
      { key: "budget", label: "الميزانية", type: "money", min: 0 },
      { key: "startDate", label: "البداية", type: "date" },
      { key: "dueDate", label: "التسليم", type: "date", list: true },
      { key: "progress", label: "نسبة الإنجاز %", type: "percent", list: true, min: 0, max: 100 },
      { key: "description", label: "الوصف", type: "textarea" },
    ],
  },

  tasks: {
    key: "tasks",
    label: "المهام",
    singular: "مهمة",
    icon: "✅",
    group: "ops",
    titleField: "title",
    searchFields: ["title"],
    statusField: "status",
    kanban: true,
    sortField: "dueDate",
    read: ALL,
    write: ALL,
    ownField: "assigneeId",
    ownFor: ["employee"],
    fields: [
      { key: "title", label: "المهمة", type: "text", required: true, list: true },
      { key: "projectId", label: "المشروع", type: "relation", relation: "projects", list: true },
      { key: "assigneeId", label: "المسؤول", type: "relation", relation: "employees", list: true },
      {
        key: "priority",
        label: "الأولوية",
        type: "select",
        list: true,
        default: "medium",
        options: o([
          ["low", "منخفضة", "slate"],
          ["medium", "متوسطة", "blue"],
          ["high", "عالية", "orange"],
          ["urgent", "عاجلة", "red"],
        ]),
      },
      {
        key: "status",
        label: "الحالة",
        type: "select",
        list: true,
        default: "todo",
        options: o([
          ["todo", "للتنفيذ", "slate"],
          ["in_progress", "جاري العمل", "blue"],
          ["review", "مراجعة", "amber"],
          ["done", "تم", "green"],
        ]),
      },
      { key: "dueDate", label: "موعد التسليم", type: "date", list: true },
      { key: "description", label: "التفاصيل", type: "textarea" },
    ],
  },

  content: {
    key: "content",
    label: "خطة المحتوى",
    singular: "محتوى",
    icon: "✍️",
    group: "marketing",
    titleField: "title",
    searchFields: ["title", "caption"],
    statusField: "status",
    kanban: true,
    sortField: "publishDate",
    read: ALL,
    write: ["admin", "manager", "employee"],
    ownField: "assigneeId",
    ownFor: ["employee"],
    fields: [
      { key: "title", label: "العنوان / الفكرة", type: "text", required: true, list: true },
      { key: "clientId", label: "العميل", type: "relation", relation: "clients", list: true },
      { key: "projectId", label: "المشروع", type: "relation", relation: "projects" },
      { key: "platform", label: "المنصة", type: "select", list: true, default: "instagram", options: PLATFORMS },
      {
        key: "type",
        label: "النوع",
        type: "select",
        list: true,
        default: "post",
        options: o([
          ["post", "بوست"],
          ["carousel", "كاروسيل"],
          ["reel", "ريلز"],
          ["story", "ستوري"],
          ["video", "فيديو"],
          ["article", "مقال"],
        ]),
      },
      {
        key: "status",
        label: "الحالة",
        type: "select",
        list: true,
        default: "idea",
        options: o([
          ["idea", "فكرة", "slate"],
          ["writing", "كتابة", "indigo"],
          ["design", "تصميم", "blue"],
          ["review", "مراجعة العميل", "amber"],
          ["approved", "معتمد", "teal"],
          ["scheduled", "مجدول", "orange"],
          ["published", "منشور", "green"],
        ]),
      },
      { key: "publishDate", label: "تاريخ النشر", type: "date", list: true },
      { key: "assigneeId", label: "المسؤول", type: "relation", relation: "employees" },
      { key: "caption", label: "الكابشن / النص", type: "textarea" },
    ],
  },

  campaigns: {
    key: "campaigns",
    label: "الحملات الإعلانية",
    singular: "حملة",
    icon: "📣",
    group: "marketing",
    titleField: "name",
    searchFields: ["name"],
    statusField: "status",
    sortField: "startDate",
    read: ["admin", "manager", "accountant", "sales"],
    write: MGMT,
    fields: [
      { key: "name", label: "اسم الحملة", type: "text", required: true, list: true },
      { key: "clientId", label: "العميل", type: "relation", relation: "clients", list: true },
      { key: "platform", label: "المنصة", type: "select", list: true, default: "meta", options: PLATFORMS },
      {
        key: "objective",
        label: "الهدف",
        type: "select",
        default: "leads",
        options: o([
          ["awareness", "الوعي"],
          ["traffic", "زيارات"],
          ["engagement", "تفاعل"],
          ["leads", "عملاء محتملين"],
          ["messages", "رسائل"],
          ["sales", "مبيعات"],
        ]),
      },
      { key: "budget", label: "الميزانية", type: "money", list: true, min: 0 },
      { key: "spent", label: "المصروف", type: "money", list: true, min: 0 },
      { key: "startDate", label: "البداية", type: "date" },
      { key: "endDate", label: "النهاية", type: "date" },
      {
        key: "status",
        label: "الحالة",
        type: "select",
        list: true,
        default: "draft",
        options: o([
          ["draft", "مسودة", "slate"],
          ["active", "شغالة", "green"],
          ["paused", "متوقفة", "amber"],
          ["completed", "منتهية", "blue"],
        ]),
      },
      { key: "impressions", label: "مرات الظهور", type: "number", min: 0 },
      { key: "clicks", label: "النقرات", type: "number", min: 0 },
      { key: "leadsCount", label: "العملاء المحتملين", type: "number", list: true, min: 0 },
      { key: "conversions", label: "التحويلات", type: "number", min: 0 },
    ],
  },

  invoices: {
    key: "invoices",
    label: "الفواتير",
    singular: "فاتورة",
    icon: "🧾",
    group: "finance",
    titleField: "number",
    searchFields: ["number"],
    statusField: "status",
    sortField: "issueDate",
    read: ["admin", "manager", "accountant"],
    write: FIN,
    fields: [
      { key: "number", label: "رقم الفاتورة", type: "text", required: true, list: true },
      { key: "clientId", label: "العميل", type: "relation", relation: "clients", required: true, list: true },
      { key: "contractId", label: "العقد", type: "relation", relation: "contracts" },
      { key: "issueDate", label: "تاريخ الإصدار", type: "date", required: true, list: true },
      { key: "dueDate", label: "تاريخ الاستحقاق", type: "date", list: true },
      { key: "amount", label: "المبلغ قبل الضريبة", type: "money", required: true, min: 0 },
      { key: "tax", label: "الضريبة", type: "money", min: 0, default: 0 },
      { key: "total", label: "الإجمالي", type: "money", readOnly: true, list: true },
      { key: "paidAmount", label: "المدفوع", type: "money", readOnly: true, list: true },
      {
        key: "status",
        label: "الحالة",
        type: "select",
        list: true,
        default: "draft",
        options: o([
          ["draft", "مسودة", "slate"],
          ["sent", "مُرسلة", "blue"],
          ["partial", "مدفوعة جزئيًا", "amber"],
          ["paid", "مدفوعة", "green"],
          ["overdue", "متأخرة", "red"],
          ["cancelled", "ملغاة", "slate"],
        ]),
      },
      { key: "notes", label: "ملاحظات", type: "textarea" },
    ],
  },

  payments: {
    key: "payments",
    label: "التحصيلات",
    singular: "دفعة",
    icon: "💵",
    group: "finance",
    titleField: "reference",
    searchFields: ["reference"],
    sortField: "date",
    read: ["admin", "manager", "accountant"],
    write: FIN,
    fields: [
      { key: "invoiceId", label: "الفاتورة", type: "relation", relation: "invoices", required: true, list: true },
      { key: "amount", label: "المبلغ", type: "money", required: true, list: true, min: 0.01 },
      { key: "date", label: "التاريخ", type: "date", required: true, list: true },
      { key: "method", label: "طريقة الدفع", type: "select", list: true, default: "bank", options: PAY_METHODS },
      { key: "reference", label: "المرجع / رقم العملية", type: "text", list: true },
    ],
  },

  expenses: {
    key: "expenses",
    label: "المصروفات",
    singular: "مصروف",
    icon: "💸",
    group: "finance",
    titleField: "description",
    searchFields: ["description", "vendor"],
    statusField: "category",
    sortField: "date",
    read: ["admin", "manager", "accountant"],
    write: FIN,
    fields: [
      { key: "description", label: "البيان", type: "text", required: true, list: true },
      {
        key: "category",
        label: "التصنيف",
        type: "select",
        list: true,
        default: "other",
        options: o([
          ["rent", "إيجار", "indigo"],
          ["ads", "ميزانيات إعلانية", "orange"],
          ["software", "برامج واشتراكات", "blue"],
          ["utilities", "مرافق وإنترنت", "teal"],
          ["equipment", "أجهزة ومعدات", "slate"],
          ["freelancers", "فريلانسرز", "amber"],
          ["marketing", "تسويق للشركة", "green"],
          ["salaries", "رواتب", "red"],
          ["other", "أخرى", "slate"],
        ]),
      },
      { key: "amount", label: "المبلغ", type: "money", required: true, list: true, min: 0.01 },
      { key: "date", label: "التاريخ", type: "date", required: true, list: true },
      { key: "vendor", label: "المورد / الجهة", type: "text", list: true },
      { key: "method", label: "طريقة الدفع", type: "select", default: "bank", options: PAY_METHODS },
    ],
  },

  employees: {
    key: "employees",
    label: "الموظفين",
    singular: "موظف",
    icon: "🧑‍💼",
    group: "hr",
    titleField: "name",
    searchFields: ["name", "jobTitle", "phone", "email"],
    statusField: "status",
    read: ["admin", "manager", "accountant"],
    write: ["admin", "manager"],
    fields: [
      { key: "name", label: "الاسم", type: "text", required: true, list: true },
      { key: "jobTitle", label: "المسمى الوظيفي", type: "text", list: true },
      { key: "department", label: "القسم", type: "select", list: true, default: "operations", options: DEPARTMENTS },
      { key: "phone", label: "الهاتف", type: "phone" },
      { key: "email", label: "البريد", type: "email" },
      { key: "hireDate", label: "تاريخ التعيين", type: "date" },
      { key: "baseSalary", label: "الراتب الأساسي", type: "money", list: true, min: 0 },
      { key: "allowances", label: "البدلات", type: "money", min: 0 },
      { key: "commissionRate", label: "نسبة العمولة %", type: "percent", min: 0, max: 100 },
      {
        key: "status",
        label: "الحالة",
        type: "select",
        list: true,
        default: "active",
        options: o([
          ["active", "على رأس العمل", "green"],
          ["leave", "إجازة", "amber"],
          ["terminated", "منتهي", "red"],
        ]),
      },
    ],
  },

  payroll: {
    key: "payroll",
    label: "الرواتب",
    singular: "مسير راتب",
    icon: "🏦",
    group: "hr",
    titleField: "month",
    searchFields: ["month"],
    statusField: "status",
    sortField: "month",
    read: ["admin", "accountant"],
    write: FIN,
    fields: [
      { key: "employeeId", label: "الموظف", type: "relation", relation: "employees", required: true, list: true },
      { key: "month", label: "الشهر", type: "month", required: true, list: true },
      { key: "baseSalary", label: "الأساسي", type: "money", list: true, min: 0 },
      { key: "allowances", label: "البدلات", type: "money", min: 0 },
      { key: "commissions", label: "العمولات", type: "money", list: true, min: 0 },
      { key: "bonuses", label: "مكافآت", type: "money", min: 0 },
      { key: "deductions", label: "خصومات", type: "money", list: true, min: 0 },
      { key: "net", label: "صافي الراتب", type: "money", readOnly: true, list: true },
      {
        key: "status",
        label: "الحالة",
        type: "select",
        list: true,
        default: "draft",
        options: o([
          ["draft", "مسودة", "slate"],
          ["approved", "معتمد", "blue"],
          ["paid", "تم الصرف", "green"],
        ]),
      },
    ],
  },

  commissions: {
    key: "commissions",
    label: "العمولات",
    singular: "عمولة",
    icon: "🏅",
    group: "hr",
    titleField: "month",
    searchFields: ["month", "notes"],
    statusField: "status",
    sortField: "month",
    read: ["admin", "manager", "accountant", "sales"],
    write: FIN,
    ownField: "employeeId",
    ownFor: ["sales"],
    fields: [
      { key: "employeeId", label: "الموظف", type: "relation", relation: "employees", required: true, list: true },
      { key: "contractId", label: "العقد", type: "relation", relation: "contracts", list: true },
      { key: "baseAmount", label: "قيمة الأساس", type: "money", min: 0 },
      { key: "rate", label: "النسبة %", type: "percent", list: true, min: 0, max: 100 },
      { key: "amount", label: "قيمة العمولة", type: "money", readOnly: true, list: true },
      { key: "month", label: "شهر الاستحقاق", type: "month", required: true, list: true },
      {
        key: "status",
        label: "الحالة",
        type: "select",
        list: true,
        default: "pending",
        options: o([
          ["pending", "قيد المراجعة", "amber"],
          ["approved", "معتمدة", "blue"],
          ["paid", "مصروفة", "green"],
          ["rejected", "مرفوضة", "red"],
        ]),
      },
      { key: "notes", label: "ملاحظات", type: "textarea" },
    ],
  },

  users: {
    key: "users",
    label: "المستخدمين والصلاحيات",
    singular: "مستخدم",
    icon: "🔐",
    group: "system",
    titleField: "name",
    searchFields: ["name", "email"],
    statusField: "role",
    read: ["admin"],
    write: ["admin"],
    fields: [
      { key: "name", label: "الاسم", type: "text", required: true, list: true },
      { key: "email", label: "البريد (اسم الدخول)", type: "email", required: true, list: true },
      { key: "password", label: "كلمة المرور", type: "password" },
      {
        key: "role",
        label: "الدور",
        type: "select",
        list: true,
        default: "employee",
        options: ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] })),
      },
      { key: "employeeId", label: "ملف الموظف المرتبط", type: "relation", relation: "employees", list: true },
      { key: "active", label: "مفعّل", type: "boolean", list: true, default: true },
    ],
  },
};

export const ENTITY_KEYS = Object.keys(ENTITIES) as EntityKey[];

export const GROUPS: { key: Entity["group"]; label: string }[] = [
  { key: "crm", label: "العملاء والمبيعات" },
  { key: "ops", label: "التشغيل" },
  { key: "marketing", label: "المحتوى والإعلانات" },
  { key: "finance", label: "الحسابات" },
  { key: "hr", label: "الموارد البشرية" },
  { key: "system", label: "النظام" },
];

export function isEntityKey(k: string): k is EntityKey {
  return k in ENTITIES;
}

export function canRead(role: Role, e: Entity) {
  return e.read.includes(role);
}
export function canWrite(role: Role, e: Entity) {
  return e.write.includes(role);
}

export function optionLabel(field: Field | undefined, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const opt = field?.options?.find((x) => x.value === value);
  return opt?.label ?? String(value);
}

export function optionColor(field: Field | undefined, value: unknown): string {
  return field?.options?.find((x) => x.value === value)?.color ?? "slate";
}
