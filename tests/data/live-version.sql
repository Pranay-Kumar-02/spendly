-- The tables as they were on the live database on 2026-12-25 (structure only). Used to test the migration.
create table settings (id uuid primary key, display_name text, profile_pic text, theme text default 'purple', language text default 'English', dark_mode bool default false, budget numeric default 0, pin_code text, pin_lock_enabled bool default false, app_lock bool default false, budget_alerts bool default true, weekly_report bool default false, transaction_notif bool default true, bill_reminders bool default true);
create table budgets (id uuid primary key, total_budget numeric default 0, updated_at timestamptz default now());
create table expenses (id uuid primary key default gen_random_uuid(), user_id uuid not null, amount numeric not null, category text, description text, date timestamptz default now(), created_at timestamptz default now());
create table income (id uuid primary key default gen_random_uuid(), user_id uuid not null, amount numeric not null, type text, description text, date timestamptz default now(), created_at timestamptz default now());
create table goals (id uuid primary key default gen_random_uuid(), user_id uuid not null, name text, target numeric, saved numeric default 0, deadline text, created_at timestamptz default now());
create table bills (id uuid primary key default gen_random_uuid(), user_id uuid not null, name text, amount numeric, due_date text, category text, is_paid bool default false, created_at timestamptz default now());
create table creditcards (id uuid primary key default gen_random_uuid(), user_id uuid not null, name text, limit_amount numeric, balance numeric, due_date text, created_at timestamptz default now());
create table emergency (id uuid primary key default gen_random_uuid(), user_id uuid not null, amount numeric, note text, created_at timestamptz default now());
create table subscriptions (id uuid primary key default gen_random_uuid(), user_id uuid not null, name text, amount numeric, billing_cycle text, next_due text, created_at timestamptz default now());
create table loans (id uuid primary key default gen_random_uuid(), user_id uuid not null, name text, principal numeric, interest_rate numeric, tenure_months int4, emi numeric, created_at timestamptz default now());
create table sip (id uuid primary key default gen_random_uuid(), user_id uuid not null, name text, amount numeric, frequency text, start_date text, created_at timestamptz default now());
do $$
declare tab text;
begin
  foreach tab in array array['settings', 'budgets', 'expenses', 'income', 'goals', 'bills', 'creditcards', 'emergency', 'subscriptions', 'loans', 'sip'] loop
    execute format('alter table %I enable row level security', tab);
    execute format('create policy "Users own data" on %1$I for all using (auth.uid() = %2$I) with check (auth.uid() = %2$I)', tab, case when tab in ('settings', 'budgets') then 'id' else 'user_id' end);
    execute format('alter table %1$I add constraint %3$I foreign key (%2$I) references auth.users (id)', tab, case when tab in ('settings', 'budgets') then 'id' else 'user_id' end, tab || '_fkey');
  end loop;
end $$;
