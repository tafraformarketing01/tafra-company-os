-- =====================================================================
-- TAFRA Company OS — Supabase schema
-- Tables, roles, row-level security, business-rule triggers, and
-- encrypted client account passwords (admin only).
-- Safe to run once on an empty project.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- profiles (one per auth user) ----------
create table public.employees (
  id bigint generated always as identity primary key,
  name text not null,
  "jobTitle" text,
  department text not null default 'operations',
  phone text,
  email text,
  "hireDate" date,
  "baseSalary" numeric(14,2) not null default 0,
  allowances numeric(14,2) not null default 0,
  "commissionRate" numeric(5,2) not null default 0 check ("commissionRate" between 0 and 100),
  status text not null default 'active',
  "createdAt" timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  email text not null,
  role text not null default 'employee' check (role in ('admin','manager','accountant','sales','employee')),
  "employeeId" bigint references public.employees(id) on delete set null,
  active boolean not null default false,
  "createdAt" timestamptz not null default now()
);

-- ---------- helpers used by every policy ----------
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create or replace function public.my_emp() returns bigint
language sql stable security definer set search_path = public as $$
  select "employeeId" from public.profiles where id = auth.uid() and active
$$;

create or replace function public.has_role(roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = any(roles), false)
$$;

create or replace function public.cairo_today() returns date
language sql stable as $$ select (now() at time zone 'Africa/Cairo')::date $$;

-- new auth user -> profile (inactive until the admin activates it; the owner email is admin)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, name, role, active)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    case when lower(new.email) = 'tafraformarketing01@gmail.com' then 'admin' else 'employee' end,
    lower(new.email) = 'tafraformarketing01@gmail.com'
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- an admin cannot demote or deactivate themselves (avoids locking everyone out)
create or replace function public.protect_self_admin() returns trigger
language plpgsql as $$
begin
  if old.id = auth.uid() and old.role = 'admin' and (new.role <> 'admin' or not new.active) then
    raise exception 'لا يمكنك إزالة صلاحية المدير أو تعطيل حسابك الحالي';
  end if;
  new.email := old.email;
  return new;
end $$;
create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_self_admin();

alter table public.profiles enable row level security;
create policy "profiles_select" on public.profiles for select to authenticated
  using (id = auth.uid() or public.has_role(array['admin']));
create policy "profiles_update" on public.profiles for update to authenticated
  using (public.has_role(array['admin'])) with check (public.has_role(array['admin']));
create policy "profiles_delete" on public.profiles for delete to authenticated
  using (public.has_role(array['admin']) and id <> auth.uid());

-- ---------- business tables ----------
create table public.clients (
  id bigint generated always as identity primary key,
  name text not null,
  company text, phone text, email text, industry text, source text,
  status text not null default 'active',
  "accountManagerId" bigint references public.employees(id) on delete set null,
  notes text,
  "createdAt" timestamptz not null default now()
);

create table public.leads (
  id bigint generated always as identity primary key,
  title text not null,
  "clientId" bigint references public.clients(id) on delete set null,
  "contactName" text, phone text, source text,
  stage text not null default 'new',
  value numeric(14,2) not null default 0,
  "ownerId" bigint references public.employees(id) on delete set null,
  "expectedClose" date,
  notes text,
  "createdAt" timestamptz not null default now()
);

create table public.contracts (
  id bigint generated always as identity primary key,
  number text not null unique,
  title text not null,
  "clientId" bigint not null references public.clients(id) on delete restrict,
  type text not null default 'retainer',
  value numeric(14,2) not null default 0,
  "startDate" date, "endDate" date,
  status text not null default 'draft',
  "salesEmployeeId" bigint references public.employees(id) on delete set null,
  notes text,
  "createdAt" timestamptz not null default now()
);

create table public.projects (
  id bigint generated always as identity primary key,
  name text not null,
  "clientId" bigint references public.clients(id) on delete set null,
  "contractId" bigint references public.contracts(id) on delete set null,
  "managerId" bigint references public.employees(id) on delete set null,
  status text not null default 'planning',
  budget numeric(14,2) not null default 0,
  "startDate" date, "dueDate" date,
  progress numeric(5,2) not null default 0 check (progress between 0 and 100),
  description text,
  "createdAt" timestamptz not null default now()
);

create table public.tasks (
  id bigint generated always as identity primary key,
  title text not null,
  "projectId" bigint references public.projects(id) on delete cascade,
  "assigneeId" bigint references public.employees(id) on delete set null,
  priority text not null default 'medium',
  status text not null default 'todo',
  "dueDate" date,
  description text,
  "createdAt" timestamptz not null default now()
);

create table public.content (
  id bigint generated always as identity primary key,
  title text not null,
  "clientId" bigint references public.clients(id) on delete cascade,
  "projectId" bigint references public.projects(id) on delete set null,
  platform text not null default 'instagram',
  type text not null default 'post',
  status text not null default 'idea',
  "publishDate" date,
  "assigneeId" bigint references public.employees(id) on delete set null,
  caption text,
  "createdAt" timestamptz not null default now()
);

create table public.campaigns (
  id bigint generated always as identity primary key,
  name text not null,
  "clientId" bigint references public.clients(id) on delete cascade,
  platform text not null default 'meta',
  objective text not null default 'leads',
  budget numeric(14,2) not null default 0,
  spent numeric(14,2) not null default 0,
  "startDate" date, "endDate" date,
  status text not null default 'draft',
  impressions bigint not null default 0,
  clicks bigint not null default 0,
  "leadsCount" bigint not null default 0,
  conversions bigint not null default 0,
  "createdAt" timestamptz not null default now()
);

create table public.invoices (
  id bigint generated always as identity primary key,
  number text not null unique,
  "clientId" bigint not null references public.clients(id) on delete restrict,
  "contractId" bigint references public.contracts(id) on delete set null,
  "issueDate" date not null default public.cairo_today(),
  "dueDate" date,
  amount numeric(14,2) not null default 0,
  tax numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  "paidAmount" numeric(14,2) not null default 0,
  status text not null default 'draft',
  notes text,
  "createdAt" timestamptz not null default now()
);

create table public.payments (
  id bigint generated always as identity primary key,
  "invoiceId" bigint not null references public.invoices(id) on delete cascade,
  amount numeric(14,2) not null check (amount > 0),
  date date not null default public.cairo_today(),
  method text not null default 'bank',
  reference text,
  "createdAt" timestamptz not null default now()
);

create table public.expenses (
  id bigint generated always as identity primary key,
  category text not null default 'other',
  description text not null,
  amount numeric(14,2) not null check (amount > 0),
  date date not null default public.cairo_today(),
  vendor text,
  method text not null default 'bank',
  "createdAt" timestamptz not null default now()
);

create table public.payroll (
  id bigint generated always as identity primary key,
  "employeeId" bigint not null references public.employees(id) on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  "baseSalary" numeric(14,2) not null default 0,
  allowances numeric(14,2) not null default 0,
  commissions numeric(14,2) not null default 0,
  bonuses numeric(14,2) not null default 0,
  deductions numeric(14,2) not null default 0,
  net numeric(14,2) not null default 0,
  status text not null default 'draft',
  "createdAt" timestamptz not null default now(),
  unique ("employeeId", month)
);

create table public.commissions (
  id bigint generated always as identity primary key,
  "employeeId" bigint not null references public.employees(id) on delete cascade,
  "contractId" bigint references public.contracts(id) on delete set null,
  "baseAmount" numeric(14,2) not null default 0,
  rate numeric(5,2) not null default 0,
  amount numeric(14,2) not null default 0,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  status text not null default 'pending',
  notes text,
  "createdAt" timestamptz not null default now()
);

-- client social-media / ads accounts. Passwords are encrypted with a key kept in Supabase Vault.
create table public.client_accounts (
  id bigint generated always as identity primary key,
  "clientId" bigint not null references public.clients(id) on delete cascade,
  platform text not null default 'facebook',
  username text,
  url text,
  "twoFactor" text,
  notes text,
  "passwordEnc" bytea,
  "hasPassword" boolean generated always as ("passwordEnc" is not null) stored,
  "passwordUpdatedAt" timestamptz,
  "createdAt" timestamptz not null default now()
);

create table public.activity (
  id bigint generated always as identity primary key,
  "userId" uuid,
  "userName" text,
  action text not null,
  entity text not null,
  "entityId" bigint,
  summary text,
  "createdAt" timestamptz not null default now()
);
alter table public.activity enable row level security;
create policy "activity_select" on public.activity for select to authenticated
  using (public.has_role(array['admin','manager']));

-- indexes on foreign keys and common filters
create index on public.clients ("accountManagerId");
create index on public.leads (stage); create index on public.leads ("ownerId"); create index on public.leads ("clientId");
create index on public.contracts ("clientId"); create index on public.contracts (status);
create index on public.projects ("clientId"); create index on public.projects (status);
create index on public.tasks ("assigneeId"); create index on public.tasks ("projectId"); create index on public.tasks (status);
create index on public.content ("assigneeId"); create index on public.content ("publishDate");
create index on public.campaigns ("clientId");
create index on public.invoices ("clientId"); create index on public.invoices (status);
create index on public.payments ("invoiceId"); create index on public.payments (date);
create index on public.expenses (date);
create index on public.payroll (month);
create index on public.commissions ("employeeId", month); create index on public.commissions ("contractId");
create index on public.client_accounts ("clientId");
create index on public.activity ("createdAt" desc);

-- ---------- activity log (who did what) ----------
create or replace function public.log_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb; act text;
begin
  if tg_op = 'DELETE' then r := to_jsonb(old); act := 'delete';
  elsif tg_op = 'INSERT' then r := to_jsonb(new); act := 'create';
  else r := to_jsonb(new); act := 'update'; end if;
  insert into public.activity ("userId", "userName", action, entity, "entityId", summary)
  values (
    auth.uid(),
    (select name from public.profiles where id = auth.uid()),
    act, tg_table_name, (r->>'id')::bigint,
    tg_argv[1] || ': ' || coalesce(r->>tg_argv[0], '#' || (r->>'id'))
  );
  return null;
end $$;

-- ---------- business rules ----------
-- invoices: total = amount + tax; paidAmount only changes through payments; status derived
create or replace function public.invoices_before() returns trigger
language plpgsql as $$
declare t date := public.cairo_today();
begin
  new.total := round(coalesce(new.amount,0) + coalesce(new.tax,0), 2);
  if tg_op = 'INSERT' then new."paidAmount" := 0;
  elsif coalesce(current_setting('tafra.internal', true), '') <> '1' then new."paidAmount" := old."paidAmount";
  end if;
  if new.status <> 'cancelled' then
    if new.total > 0 and new."paidAmount" >= new.total - 0.005 then new.status := 'paid';
    elsif new."paidAmount" > 0 then new.status := case when new."dueDate" < t then 'overdue' else 'partial' end;
    elsif new.status = 'draft' then null;
    elsif new."dueDate" < t then new.status := 'overdue';
    elsif new.status in ('paid','partial','overdue') then new.status := 'sent';
    end if;
  end if;
  return new;
end $$;
create trigger invoices_before before insert or update on public.invoices
  for each row execute function public.invoices_before();

create or replace function public.recalc_invoice(inv bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('tafra.internal', '1', true);
  update public.invoices
     set "paidAmount" = (select coalesce(sum(amount),0) from public.payments where "invoiceId" = inv)
   where id = inv;
  perform set_config('tafra.internal', '', true);
end $$;
revoke execute on function public.recalc_invoice(bigint) from public, anon, authenticated;

create or replace function public.payments_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('INSERT','UPDATE') then perform public.recalc_invoice(new."invoiceId"); end if;
  if tg_op in ('DELETE','UPDATE') and (tg_op = 'DELETE' or old."invoiceId" <> new."invoiceId") then
    perform public.recalc_invoice(old."invoiceId");
  end if;
  return null;
end $$;
create trigger payments_after after insert or update or delete on public.payments
  for each row execute function public.payments_after();

-- payroll: net computed; paying a payroll line marks that month's approved commissions as paid
create or replace function public.payroll_before() returns trigger
language plpgsql as $$
begin
  new.net := round(coalesce(new."baseSalary",0) + coalesce(new.allowances,0) + coalesce(new.commissions,0)
                   + coalesce(new.bonuses,0) - coalesce(new.deductions,0), 2);
  return new;
end $$;
create trigger payroll_before before insert or update on public.payroll
  for each row execute function public.payroll_before();

create or replace function public.payroll_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'paid' and (tg_op = 'INSERT' or old.status <> 'paid') then
    update public.commissions set status = 'paid'
     where "employeeId" = new."employeeId" and month = new.month and status = 'approved';
  end if;
  return null;
end $$;
create trigger payroll_after after insert or update on public.payroll
  for each row execute function public.payroll_after();

-- commissions: amount = base x rate
create or replace function public.commissions_before() returns trigger
language plpgsql as $$
begin
  new.amount := round(coalesce(new."baseAmount",0) * coalesce(new.rate,0) / 100, 2);
  return new;
end $$;
create trigger commissions_before before insert or update on public.commissions
  for each row execute function public.commissions_before();

-- projects: completed => 100%
create or replace function public.projects_before() returns trigger
language plpgsql as $$
begin
  if new.status = 'completed' then new.progress := 100; end if;
  return new;
end $$;
create trigger projects_before before insert or update on public.projects
  for each row execute function public.projects_before();

-- contracts: activation creates the sales commission once
create or replace function public.contracts_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare rate numeric;
begin
  if new.status = 'active' and new."salesEmployeeId" is not null
     and (tg_op = 'INSERT' or old.status <> 'active') then
    select "commissionRate" into rate from public.employees where id = new."salesEmployeeId";
    if coalesce(rate,0) > 0 and not exists (
      select 1 from public.commissions where "contractId" = new.id and "employeeId" = new."salesEmployeeId") then
      insert into public.commissions ("employeeId","contractId","baseAmount",rate,month,status,notes)
      values (new."salesEmployeeId", new.id, new.value, rate,
              to_char(coalesce(new."startDate", public.cairo_today()), 'YYYY-MM'),
              'pending', 'عمولة تلقائية على العقد ' || new.number);
    end if;
  end if;
  return null;
end $$;
create trigger contracts_after after insert or update on public.contracts
  for each row execute function public.contracts_after();


alter table public.employees enable row level security;
create policy "employees_select" on public.employees for select to authenticated using (public.has_role(array['admin','manager','accountant']));
create policy "employees_insert" on public.employees for insert to authenticated with check (public.has_role(array['admin','manager']));
create policy "employees_update" on public.employees for update to authenticated using (public.has_role(array['admin','manager'])) with check (public.has_role(array['admin','manager']));
create policy "employees_delete" on public.employees for delete to authenticated using (public.has_role(array['admin','manager']));
create trigger employees_activity after insert or update or delete on public.employees for each row execute function public.log_activity('name','موظف');

alter table public.clients enable row level security;
create policy "clients_select" on public.clients for select to authenticated using (public.has_role(array['admin','manager','accountant','sales','employee']));
create policy "clients_insert" on public.clients for insert to authenticated with check (public.has_role(array['admin','manager','sales']));
create policy "clients_update" on public.clients for update to authenticated using (public.has_role(array['admin','manager','sales'])) with check (public.has_role(array['admin','manager','sales']));
create policy "clients_delete" on public.clients for delete to authenticated using (public.has_role(array['admin','manager','sales']));
create trigger clients_activity after insert or update or delete on public.clients for each row execute function public.log_activity('name','عميل');

alter table public.leads enable row level security;
create policy "leads_select" on public.leads for select to authenticated using (public.has_role(array['admin','manager','sales']) and (not public.has_role(array['sales']) or "ownerId" = public.my_emp()));
create policy "leads_insert" on public.leads for insert to authenticated with check (public.has_role(array['admin','manager','sales']) and (not public.has_role(array['sales']) or "ownerId" = public.my_emp()));
create policy "leads_update" on public.leads for update to authenticated using (public.has_role(array['admin','manager','sales']) and (not public.has_role(array['sales']) or "ownerId" = public.my_emp())) with check (public.has_role(array['admin','manager','sales']) and (not public.has_role(array['sales']) or "ownerId" = public.my_emp()));
create policy "leads_delete" on public.leads for delete to authenticated using (public.has_role(array['admin','manager','sales']) and (not public.has_role(array['sales']) or "ownerId" = public.my_emp()));
create trigger leads_activity after insert or update or delete on public.leads for each row execute function public.log_activity('title','فرصة بيع');

alter table public.contracts enable row level security;
create policy "contracts_select" on public.contracts for select to authenticated using (public.has_role(array['admin','manager','accountant','sales']));
create policy "contracts_insert" on public.contracts for insert to authenticated with check (public.has_role(array['admin','manager','sales']));
create policy "contracts_update" on public.contracts for update to authenticated using (public.has_role(array['admin','manager','sales'])) with check (public.has_role(array['admin','manager','sales']));
create policy "contracts_delete" on public.contracts for delete to authenticated using (public.has_role(array['admin','manager','sales']));
create trigger contracts_activity after insert or update or delete on public.contracts for each row execute function public.log_activity('title','عقد');

alter table public.projects enable row level security;
create policy "projects_select" on public.projects for select to authenticated using (public.has_role(array['admin','manager','accountant','sales','employee']));
create policy "projects_insert" on public.projects for insert to authenticated with check (public.has_role(array['admin','manager']));
create policy "projects_update" on public.projects for update to authenticated using (public.has_role(array['admin','manager'])) with check (public.has_role(array['admin','manager']));
create policy "projects_delete" on public.projects for delete to authenticated using (public.has_role(array['admin','manager']));
create trigger projects_activity after insert or update or delete on public.projects for each row execute function public.log_activity('name','مشروع');

alter table public.tasks enable row level security;
create policy "tasks_select" on public.tasks for select to authenticated using (public.has_role(array['admin','manager','accountant','sales','employee']) and (not public.has_role(array['employee']) or "assigneeId" = public.my_emp()));
create policy "tasks_insert" on public.tasks for insert to authenticated with check (public.has_role(array['admin','manager','accountant','sales','employee']) and (not public.has_role(array['employee']) or "assigneeId" = public.my_emp()));
create policy "tasks_update" on public.tasks for update to authenticated using (public.has_role(array['admin','manager','accountant','sales','employee']) and (not public.has_role(array['employee']) or "assigneeId" = public.my_emp())) with check (public.has_role(array['admin','manager','accountant','sales','employee']) and (not public.has_role(array['employee']) or "assigneeId" = public.my_emp()));
create policy "tasks_delete" on public.tasks for delete to authenticated using (public.has_role(array['admin','manager','accountant','sales','employee']) and (not public.has_role(array['employee']) or "assigneeId" = public.my_emp()));
create trigger tasks_activity after insert or update or delete on public.tasks for each row execute function public.log_activity('title','مهمة');

alter table public.content enable row level security;
create policy "content_select" on public.content for select to authenticated using (public.has_role(array['admin','manager','accountant','sales','employee']) and (not public.has_role(array['employee']) or "assigneeId" = public.my_emp()));
create policy "content_insert" on public.content for insert to authenticated with check (public.has_role(array['admin','manager','employee']) and (not public.has_role(array['employee']) or "assigneeId" = public.my_emp()));
create policy "content_update" on public.content for update to authenticated using (public.has_role(array['admin','manager','employee']) and (not public.has_role(array['employee']) or "assigneeId" = public.my_emp())) with check (public.has_role(array['admin','manager','employee']) and (not public.has_role(array['employee']) or "assigneeId" = public.my_emp()));
create policy "content_delete" on public.content for delete to authenticated using (public.has_role(array['admin','manager','employee']) and (not public.has_role(array['employee']) or "assigneeId" = public.my_emp()));
create trigger content_activity after insert or update or delete on public.content for each row execute function public.log_activity('title','محتوى');

alter table public.campaigns enable row level security;
create policy "campaigns_select" on public.campaigns for select to authenticated using (public.has_role(array['admin','manager','accountant','sales']));
create policy "campaigns_insert" on public.campaigns for insert to authenticated with check (public.has_role(array['admin','manager']));
create policy "campaigns_update" on public.campaigns for update to authenticated using (public.has_role(array['admin','manager'])) with check (public.has_role(array['admin','manager']));
create policy "campaigns_delete" on public.campaigns for delete to authenticated using (public.has_role(array['admin','manager']));
create trigger campaigns_activity after insert or update or delete on public.campaigns for each row execute function public.log_activity('name','حملة');

alter table public.invoices enable row level security;
create policy "invoices_select" on public.invoices for select to authenticated using (public.has_role(array['admin','manager','accountant']));
create policy "invoices_insert" on public.invoices for insert to authenticated with check (public.has_role(array['admin','accountant']));
create policy "invoices_update" on public.invoices for update to authenticated using (public.has_role(array['admin','accountant'])) with check (public.has_role(array['admin','accountant']));
create policy "invoices_delete" on public.invoices for delete to authenticated using (public.has_role(array['admin','accountant']));
create trigger invoices_activity after insert or update or delete on public.invoices for each row execute function public.log_activity('number','فاتورة');

alter table public.payments enable row level security;
create policy "payments_select" on public.payments for select to authenticated using (public.has_role(array['admin','manager','accountant']));
create policy "payments_insert" on public.payments for insert to authenticated with check (public.has_role(array['admin','accountant']));
create policy "payments_update" on public.payments for update to authenticated using (public.has_role(array['admin','accountant'])) with check (public.has_role(array['admin','accountant']));
create policy "payments_delete" on public.payments for delete to authenticated using (public.has_role(array['admin','accountant']));
create trigger payments_activity after insert or update or delete on public.payments for each row execute function public.log_activity('reference','دفعة');

alter table public.expenses enable row level security;
create policy "expenses_select" on public.expenses for select to authenticated using (public.has_role(array['admin','manager','accountant']));
create policy "expenses_insert" on public.expenses for insert to authenticated with check (public.has_role(array['admin','accountant']));
create policy "expenses_update" on public.expenses for update to authenticated using (public.has_role(array['admin','accountant'])) with check (public.has_role(array['admin','accountant']));
create policy "expenses_delete" on public.expenses for delete to authenticated using (public.has_role(array['admin','accountant']));
create trigger expenses_activity after insert or update or delete on public.expenses for each row execute function public.log_activity('description','مصروف');

alter table public.payroll enable row level security;
create policy "payroll_select" on public.payroll for select to authenticated using (public.has_role(array['admin','accountant']));
create policy "payroll_insert" on public.payroll for insert to authenticated with check (public.has_role(array['admin','accountant']));
create policy "payroll_update" on public.payroll for update to authenticated using (public.has_role(array['admin','accountant'])) with check (public.has_role(array['admin','accountant']));
create policy "payroll_delete" on public.payroll for delete to authenticated using (public.has_role(array['admin','accountant']));
create trigger payroll_activity after insert or update or delete on public.payroll for each row execute function public.log_activity('month','مسير راتب');

alter table public.commissions enable row level security;
create policy "commissions_select" on public.commissions for select to authenticated using (public.has_role(array['admin','manager','accountant','sales']) and (not public.has_role(array['sales']) or "employeeId" = public.my_emp()));
create policy "commissions_insert" on public.commissions for insert to authenticated with check (public.has_role(array['admin','accountant']) and (not public.has_role(array['sales']) or "employeeId" = public.my_emp()));
create policy "commissions_update" on public.commissions for update to authenticated using (public.has_role(array['admin','accountant']) and (not public.has_role(array['sales']) or "employeeId" = public.my_emp())) with check (public.has_role(array['admin','accountant']) and (not public.has_role(array['sales']) or "employeeId" = public.my_emp()));
create policy "commissions_delete" on public.commissions for delete to authenticated using (public.has_role(array['admin','accountant']) and (not public.has_role(array['sales']) or "employeeId" = public.my_emp()));
create trigger commissions_activity after insert or update or delete on public.commissions for each row execute function public.log_activity('month','عمولة');

alter table public.client_accounts enable row level security;
create policy "client_accounts_select" on public.client_accounts for select to authenticated using (public.has_role(array['admin']));
create policy "client_accounts_insert" on public.client_accounts for insert to authenticated with check (public.has_role(array['admin']));
create policy "client_accounts_update" on public.client_accounts for update to authenticated using (public.has_role(array['admin'])) with check (public.has_role(array['admin']));
create policy "client_accounts_delete" on public.client_accounts for delete to authenticated using (public.has_role(array['admin']));
create trigger client_accounts_activity after insert or update or delete on public.client_accounts for each row execute function public.log_activity('platform','حساب عميل');

-- ---------- RPC: generate the month's payroll (admin / accountant) ----------
create or replace function public.generate_payroll(p_month text) returns json
language plpgsql security definer set search_path = public as $$
declare created int;
begin
  if not public.has_role(array['admin','accountant']) then raise exception 'ليس لديك صلاحية'; end if;
  if p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'شهر غير صحيح'; end if;
  insert into public.payroll ("employeeId", month, "baseSalary", allowances, commissions, status)
  select e.id, p_month, e."baseSalary", e.allowances,
         coalesce((select sum(c.amount) from public.commissions c
                    where c."employeeId" = e.id and c.month = p_month and c.status = 'approved'), 0),
         'draft'
    from public.employees e
   where e.status = 'active'
     and not exists (select 1 from public.payroll p where p."employeeId" = e.id and p.month = p_month);
  get diagnostics created = row_count;
  return json_build_object('created', created,
    'skipped', (select count(*) from public.employees where status = 'active') - created);
end $$;

-- ---------- RPC: employee names for dropdowns (any active user) ----------
create or replace function public.employee_names() returns table (id bigint, name text)
language sql stable security definer set search_path = public as $$
  select e.id, e.name from public.employees e
   where public.my_role() is not null and e.status <> 'terminated'
   order by e.name
$$;

-- ---------- client account passwords (admin only, encrypted) ----------
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'tafra_accounts_key',
                           'Encryption key for client account passwords');

create or replace function public.accounts_key() returns text
language sql stable security definer set search_path = public as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'tafra_accounts_key'
$$;
revoke execute on function public.accounts_key() from public, anon, authenticated;

create or replace function public.set_account_password(p_id bigint, p_password text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(array['admin']) then raise exception 'ليس لديك صلاحية'; end if;
  update public.client_accounts
     set "passwordEnc" = case when coalesce(p_password, '') = '' then null
                              else extensions.pgp_sym_encrypt(p_password, public.accounts_key()) end,
         "passwordUpdatedAt" = now()
   where id = p_id;
  if not found then raise exception 'الحساب غير موجود'; end if;
end $$;

create or replace function public.reveal_account_password(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare enc bytea; who text; lbl text;
begin
  if not public.has_role(array['admin']) then raise exception 'ليس لديك صلاحية'; end if;
  select a."passwordEnc", coalesce(c.name, '') || ' — ' || a.platform into enc, lbl
    from public.client_accounts a left join public.clients c on c.id = a."clientId" where a.id = p_id;
  if enc is null then return null; end if;
  select name into who from public.profiles where id = auth.uid();
  insert into public.activity ("userId","userName",action,entity,"entityId",summary)
  values (auth.uid(), who, 'reveal', 'client_accounts', p_id, 'عرض باسورد: ' || lbl);
  return extensions.pgp_sym_decrypt(enc, public.accounts_key());
end $$;

-- the encrypted column is never readable or writable directly through the API
revoke all on public.client_accounts from anon, authenticated;
grant select (id, "clientId", platform, username, url, "twoFactor", notes, "hasPassword", "passwordUpdatedAt", "createdAt")
  on public.client_accounts to authenticated;
grant insert ("clientId", platform, username, url, "twoFactor", notes) on public.client_accounts to authenticated;
grant update ("clientId", platform, username, url, "twoFactor", notes) on public.client_accounts to authenticated;
grant delete on public.client_accounts to authenticated;

-- computed columns cannot be written from the app
revoke insert, update on public.invoices from authenticated;
grant insert ("number","clientId","contractId","issueDate","dueDate",amount,tax,status,notes) on public.invoices to authenticated;
grant update ("number","clientId","contractId","issueDate","dueDate",amount,tax,status,notes) on public.invoices to authenticated;

-- nothing is reachable without signing in
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, public;
grant execute on function public.my_role(), public.my_emp(), public.has_role(text[]), public.cairo_today(),
  public.generate_payroll(text), public.employee_names(),
  public.set_account_password(bigint, text), public.reveal_account_password(bigint) to authenticated;
-- trigger functions run from triggers; they must stay executable by the roles that fire them
grant execute on function public.log_activity(), public.invoices_before(), public.payments_after(),
  public.payroll_before(), public.payroll_after(), public.commissions_before(), public.projects_before(),
  public.contracts_after(), public.protect_self_admin() to authenticated;
grant execute on function public.handle_new_user() to supabase_auth_admin;
