import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text, index, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () => integer("id").primaryKey({ autoIncrement: true });
const createdAt = () => text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`);

export const employees = sqliteTable("employees", {
  id: id(),
  name: text("name").notNull(),
  jobTitle: text("job_title"),
  department: text("department").notNull().default("operations"),
  phone: text("phone"),
  email: text("email"),
  hireDate: text("hire_date"),
  baseSalary: real("base_salary").notNull().default(0),
  allowances: real("allowances").notNull().default(0),
  commissionRate: real("commission_rate").notNull().default(0),
  status: text("status").notNull().default("active"),
  createdAt: createdAt(),
});

export const users = sqliteTable(
  "users",
  {
    id: id(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").notNull().default("employee"),
    employeeId: integer("employee_id").references(() => employees.id, { onDelete: "set null" }),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_email_uq").on(t.email)],
);

export const clients = sqliteTable(
  "clients",
  {
    id: id(),
    name: text("name").notNull(),
    company: text("company"),
    phone: text("phone"),
    email: text("email"),
    industry: text("industry"),
    source: text("source"),
    status: text("status").notNull().default("active"),
    accountManagerId: integer("account_manager_id").references(() => employees.id, { onDelete: "set null" }),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [index("clients_status_idx").on(t.status), index("clients_am_idx").on(t.accountManagerId)],
);

export const leads = sqliteTable(
  "leads",
  {
    id: id(),
    title: text("title").notNull(),
    clientId: integer("client_id").references(() => clients.id, { onDelete: "set null" }),
    contactName: text("contact_name"),
    phone: text("phone"),
    source: text("source"),
    stage: text("stage").notNull().default("new"),
    value: real("value").notNull().default(0),
    ownerId: integer("owner_id").references(() => employees.id, { onDelete: "set null" }),
    expectedClose: text("expected_close"),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [index("leads_stage_idx").on(t.stage), index("leads_owner_idx").on(t.ownerId), index("leads_client_idx").on(t.clientId)],
);

export const contracts = sqliteTable(
  "contracts",
  {
    id: id(),
    number: text("number").notNull(),
    title: text("title").notNull(),
    clientId: integer("client_id").notNull().references(() => clients.id, { onDelete: "restrict" }),
    type: text("type").notNull().default("retainer"),
    value: real("value").notNull().default(0),
    startDate: text("start_date"),
    endDate: text("end_date"),
    status: text("status").notNull().default("draft"),
    salesEmployeeId: integer("sales_employee_id").references(() => employees.id, { onDelete: "set null" }),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("contracts_number_uq").on(t.number), index("contracts_client_idx").on(t.clientId), index("contracts_status_idx").on(t.status)],
);

export const projects = sqliteTable(
  "projects",
  {
    id: id(),
    name: text("name").notNull(),
    clientId: integer("client_id").references(() => clients.id, { onDelete: "set null" }),
    contractId: integer("contract_id").references(() => contracts.id, { onDelete: "set null" }),
    managerId: integer("manager_id").references(() => employees.id, { onDelete: "set null" }),
    status: text("status").notNull().default("planning"),
    budget: real("budget").notNull().default(0),
    startDate: text("start_date"),
    dueDate: text("due_date"),
    progress: real("progress").notNull().default(0),
    description: text("description"),
    createdAt: createdAt(),
  },
  (t) => [index("projects_status_idx").on(t.status), index("projects_client_idx").on(t.clientId)],
);

export const tasks = sqliteTable(
  "tasks",
  {
    id: id(),
    title: text("title").notNull(),
    projectId: integer("project_id").references(() => projects.id, { onDelete: "cascade" }),
    assigneeId: integer("assignee_id").references(() => employees.id, { onDelete: "set null" }),
    priority: text("priority").notNull().default("medium"),
    status: text("status").notNull().default("todo"),
    dueDate: text("due_date"),
    description: text("description"),
    createdAt: createdAt(),
  },
  (t) => [index("tasks_status_idx").on(t.status), index("tasks_assignee_idx").on(t.assigneeId), index("tasks_project_idx").on(t.projectId)],
);

export const contentItems = sqliteTable(
  "content_items",
  {
    id: id(),
    title: text("title").notNull(),
    clientId: integer("client_id").references(() => clients.id, { onDelete: "cascade" }),
    projectId: integer("project_id").references(() => projects.id, { onDelete: "set null" }),
    platform: text("platform").notNull().default("instagram"),
    type: text("type").notNull().default("post"),
    status: text("status").notNull().default("idea"),
    publishDate: text("publish_date"),
    assigneeId: integer("assignee_id").references(() => employees.id, { onDelete: "set null" }),
    caption: text("caption"),
    createdAt: createdAt(),
  },
  (t) => [index("content_status_idx").on(t.status), index("content_date_idx").on(t.publishDate), index("content_assignee_idx").on(t.assigneeId)],
);

export const campaigns = sqliteTable(
  "campaigns",
  {
    id: id(),
    name: text("name").notNull(),
    clientId: integer("client_id").references(() => clients.id, { onDelete: "cascade" }),
    platform: text("platform").notNull().default("meta"),
    objective: text("objective").notNull().default("leads"),
    budget: real("budget").notNull().default(0),
    spent: real("spent").notNull().default(0),
    startDate: text("start_date"),
    endDate: text("end_date"),
    status: text("status").notNull().default("draft"),
    impressions: integer("impressions").notNull().default(0),
    clicks: integer("clicks").notNull().default(0),
    leadsCount: integer("leads_count").notNull().default(0),
    conversions: integer("conversions").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("campaigns_status_idx").on(t.status), index("campaigns_client_idx").on(t.clientId)],
);

export const invoices = sqliteTable(
  "invoices",
  {
    id: id(),
    number: text("number").notNull(),
    clientId: integer("client_id").notNull().references(() => clients.id, { onDelete: "restrict" }),
    contractId: integer("contract_id").references(() => contracts.id, { onDelete: "set null" }),
    issueDate: text("issue_date").notNull(),
    dueDate: text("due_date"),
    amount: real("amount").notNull().default(0),
    tax: real("tax").notNull().default(0),
    total: real("total").notNull().default(0),
    paidAmount: real("paid_amount").notNull().default(0),
    status: text("status").notNull().default("draft"),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("invoices_number_uq").on(t.number), index("invoices_client_idx").on(t.clientId), index("invoices_status_idx").on(t.status)],
);

export const payments = sqliteTable(
  "payments",
  {
    id: id(),
    invoiceId: integer("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
    amount: real("amount").notNull(),
    date: text("date").notNull(),
    method: text("method").notNull().default("bank"),
    reference: text("reference"),
    createdAt: createdAt(),
  },
  (t) => [index("payments_invoice_idx").on(t.invoiceId), index("payments_date_idx").on(t.date)],
);

export const expenses = sqliteTable(
  "expenses",
  {
    id: id(),
    category: text("category").notNull().default("other"),
    description: text("description").notNull(),
    amount: real("amount").notNull(),
    date: text("date").notNull(),
    vendor: text("vendor"),
    method: text("method").notNull().default("bank"),
    createdAt: createdAt(),
  },
  (t) => [index("expenses_date_idx").on(t.date), index("expenses_cat_idx").on(t.category)],
);

export const payroll = sqliteTable(
  "payroll",
  {
    id: id(),
    employeeId: integer("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
    month: text("month").notNull(),
    baseSalary: real("base_salary").notNull().default(0),
    allowances: real("allowances").notNull().default(0),
    commissions: real("commissions").notNull().default(0),
    bonuses: real("bonuses").notNull().default(0),
    deductions: real("deductions").notNull().default(0),
    net: real("net").notNull().default(0),
    status: text("status").notNull().default("draft"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("payroll_emp_month_uq").on(t.employeeId, t.month), index("payroll_month_idx").on(t.month)],
);

export const commissions = sqliteTable(
  "commissions",
  {
    id: id(),
    employeeId: integer("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
    contractId: integer("contract_id").references(() => contracts.id, { onDelete: "set null" }),
    baseAmount: real("base_amount").notNull().default(0),
    rate: real("rate").notNull().default(0),
    amount: real("amount").notNull().default(0),
    month: text("month").notNull(),
    status: text("status").notNull().default("pending"),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [index("commissions_emp_month_idx").on(t.employeeId, t.month), index("commissions_contract_idx").on(t.contractId)],
);

export const activityLog = sqliteTable(
  "activity_log",
  {
    id: id(),
    userId: integer("user_id"),
    userName: text("user_name"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: integer("entity_id"),
    summary: text("summary"),
    createdAt: createdAt(),
  },
  (t) => [index("activity_created_idx").on(t.createdAt)],
);
