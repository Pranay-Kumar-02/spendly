-- Spendly's database: tables, one rule per table that keeps each person's rows private, and the
-- functions the app calls. It can be run on an empty database or on the first version's database,
-- and more than once. It never deletes a row.
--
-- The first version wrote some values twice, as due_date and as "dueDate". This file keeps the
-- snake_case names, fills them from the old ones where they are empty, and leaves the old columns alone.

create table if not exists public.settings (id uuid primary key default auth.uid());
create table if not exists public.budgets (id uuid primary key default auth.uid());
create table if not exists public.expenses (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid());
create table if not exists public.income (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid());
create table if not exists public.goals (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid());
create table if not exists public.bills (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid());
create table if not exists public.creditcards (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid());
create table if not exists public.emergency (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid());
create table if not exists public.subscriptions (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid());
create table if not exists public.networth (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid());

alter table public.settings
  add column if not exists display_name text, add column if not exists profile_pic text,
  add column if not exists language text, add column if not exists theme text,
  add column if not exists dark_mode boolean, add column if not exists budget_alerts boolean,
  add column if not exists bill_reminders boolean, add column if not exists ai_consent boolean;
alter table public.budgets
  add column if not exists total_budget numeric, add column if not exists categories jsonb;
alter table public.expenses
  add column if not exists amount numeric, add column if not exists category text,
  add column if not exists description text, add column if not exists date date,
  add column if not exists subscription_id text, add column if not exists client_id uuid,
  add column if not exists created_at timestamptz default now();
alter table public.income
  add column if not exists amount numeric, add column if not exists type text,
  add column if not exists description text, add column if not exists date date,
  add column if not exists client_id uuid, add column if not exists created_at timestamptz default now();
alter table public.goals
  add column if not exists name text, add column if not exists target numeric,
  add column if not exists saved numeric default 0, add column if not exists deadline date,
  add column if not exists created_at timestamptz default now();
alter table public.bills
  add column if not exists name text, add column if not exists amount numeric,
  add column if not exists due_date date, add column if not exists category text,
  add column if not exists is_paid boolean, add column if not exists created_at timestamptz default now();
alter table public.creditcards
  add column if not exists card_name text, add column if not exists bank text,
  add column if not exists "limit" numeric, add column if not exists used numeric,
  add column if not exists due_date date, add column if not exists due_amount numeric,
  add column if not exists created_at timestamptz default now();
alter table public.emergency
  add column if not exists target numeric, add column if not exists saved numeric,
  add column if not exists monthly_expense numeric, add column if not exists created_at timestamptz default now(),
  add column if not exists updated_at timestamptz default now();
alter table public.subscriptions
  add column if not exists name text, add column if not exists amount numeric,
  add column if not exists category text, add column if not exists cycle text,
  add column if not exists next_date date, add column if not exists billing_day smallint,
  add column if not exists created_at timestamptz default now();
alter table public.networth
  add column if not exists assets jsonb default '{}', add column if not exists liabilities jsonb default '{}',
  add column if not exists updated_at timestamptz default now();

-- Copy what was saved only under an old name. Columns with a default get it after this, so it cannot hide an old value.
do $$
declare
  pair record;
begin
  for pair in
    select * from (values
      ('settings', 'displayName', 'display_name'), ('settings', 'profilePic', 'profile_pic'),
      ('settings', 'darkMode', 'dark_mode'), ('settings', 'budgetAlerts', 'budget_alerts'),
      ('settings', 'billReminders', 'bill_reminders'),
      ('budgets', 'totalBudget', 'total_budget'),
      ('expenses', 'createdAt', 'created_at'), ('income', 'createdAt', 'created_at'),
      ('bills', 'dueDate', 'due_date'), ('bills', 'isPaid', 'is_paid'),
      ('creditcards', 'cardName', 'card_name'), ('creditcards', 'dueDate', 'due_date'),
      ('creditcards', 'dueAmount', 'due_amount'), ('creditcards', 'name', 'card_name'),
      ('creditcards', 'limit_amount', 'limit'), ('creditcards', 'balance', 'used'),
      ('emergency', 'monthlyExpense', 'monthly_expense'), ('emergency', 'amount', 'saved'),
      ('subscriptions', 'nextDate', 'next_date'), ('subscriptions', 'next_due', 'next_date'),
      ('subscriptions', 'billing_cycle', 'cycle'), ('subscriptions', 'createdAt', 'created_at')
    ) as p (tab, old_name, new_name)
  loop
    if exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = pair.tab and column_name = pair.old_name) then
      execute format(
        'update public.%1$I set %3$I = nullif(%2$I::text, '''')::%4$s where %3$I is null and nullif(%2$I::text, '''') is not null',
        pair.tab, pair.old_name, pair.new_name,
        (select format_type(a.atttypid, a.atttypmod) from pg_attribute a
          where a.attrelid = format('public.%I', pair.tab)::regclass and a.attname = pair.new_name));
    end if;
  end loop;

  -- The Budget page kept one column per category, the Reports page one list. The list stays.
  for pair in
    select column_name as old_name from information_schema.columns
    where table_schema = 'public' and table_name = 'budgets' and column_name in
      ('Groceries', 'Rent', 'Transport', 'Food', 'Health', 'Entertainment', 'Education', 'Shopping', 'Utilities', 'Other')
  loop
    execute format(
      'update public.budgets set categories = jsonb_build_object(%1$L, %1$I) || coalesce(categories, ''{}''::jsonb) where %1$I > 0',
      pair.old_name);
  end loop;

  -- The first version saved the PIN as plain text and never used it. The PIN now stays on the device.
  for pair in
    select column_name as old_name from information_schema.columns
    where table_schema = 'public' and table_name = 'settings' and column_name in ('pinCode', 'pin_code')
  loop
    execute format('update public.settings set %1$I = null where %1$I is not null', pair.old_name);
  end loop;
end $$;

do $$
declare
  rule record;
begin
  for rule in
    select * from (values
      ('bills', 'is_paid', 'false'), ('creditcards', 'used', '0'), ('creditcards', 'due_amount', '0'),
      ('emergency', 'saved', '0'), ('subscriptions', 'cycle', '''Monthly''')
    ) as r (tab, col, value)
  loop
    execute format('alter table public.%I alter column %I set default %s', rule.tab, rule.col, rule.value);
    execute format('update public.%1$I set %2$I = %3$s where %2$I is null', rule.tab, rule.col, rule.value);
  end loop;
end $$;
-- Without a choice the app is dark. The old default would have switched new people to the light look.
alter table public.settings alter column dark_mode drop default;

update public.subscriptions set billing_day = extract(day from next_date::timestamptz at time zone 'UTC')
  where billing_day is null and next_date is not null;

-- New rows must hold a sensible amount. Older rows are left as they are.
do $$
declare
  rule record;
begin
  for rule in
    select * from (values
      ('expenses', 'amount', '> 0'), ('income', 'amount', '> 0'), ('bills', 'amount', '> 0'),
      ('subscriptions', 'amount', '> 0'), ('goals', 'target', '> 0'), ('goals', 'saved', '>= 0'),
      ('creditcards', 'limit', '> 0'), ('creditcards', 'used', '>= 0'), ('emergency', 'target', '> 0'),
      ('emergency', 'saved', '>= 0')
    ) as r (tab, col, test)
  loop
    execute format('alter table public.%I drop constraint if exists %I', rule.tab, 'spendly_' || rule.col);
    execute format('alter table public.%I add constraint %I check (%I %s) not valid',
      rule.tab, 'spendly_' || rule.col, rule.col, rule.test);
  end loop;
end $$;

create index if not exists expenses_user_date on public.expenses (user_id, date desc);
create index if not exists income_user_date on public.income (user_id, date desc);
create index if not exists goals_user on public.goals (user_id);
create index if not exists bills_user on public.bills (user_id);
create index if not exists creditcards_user on public.creditcards (user_id);
create index if not exists emergency_user on public.emergency (user_id);
create index if not exists subscriptions_user on public.subscriptions (user_id);
create index if not exists networth_user on public.networth (user_id);
-- An entry that is sent twice, because the connection dropped, is stored once.
create unique index if not exists expenses_client on public.expenses (user_id, client_id);
create unique index if not exists income_client on public.income (user_id, client_id);
-- A subscription can be booked once per date.
create unique index if not exists expenses_subscription on public.expenses (user_id, subscription_id, date);

-- How many advisor questions each person asked today. Only take_ai_turn() can change it.
create table if not exists public.ai_usage (
  user_id uuid not null, day date not null, turns integer not null default 0, primary key (user_id, day)
);

-- Private rows: a signed-in person reaches their own rows and nothing else; a visitor reaches nothing.
-- Older policies are removed first, because Postgres lets a row through when any one policy allows it.
do $$
declare
  tab text;
  old record;
  owner text;
begin
  foreach tab in array array['settings', 'budgets', 'expenses', 'income', 'goals', 'bills', 'creditcards',
                             'emergency', 'subscriptions', 'networth', 'ai_usage']
  loop
    execute format('alter table public.%I enable row level security', tab);
    for old in select policyname from pg_policies where schemaname = 'public' and tablename = tab loop
      execute format('drop policy %I on public.%I', old.policyname, tab);
    end loop;
    owner := case when tab in ('settings', 'budgets') then 'id' else 'user_id' end;
    execute format('revoke all on public.%I from anon', tab);
    if tab = 'ai_usage' then
      execute format('revoke all on public.%I from authenticated', tab);
    else
      execute format('grant select, insert, update, delete on public.%I to authenticated', tab);
      execute format(
        'create policy "Own rows only" on public.%1$I for all to authenticated
           using (%2$I::text = (select auth.uid())::text) with check (%2$I::text = (select auth.uid())::text)',
        tab, owner);
    end if;
  end loop;
end $$;

create or replace function public.next_due(due date, cycle text, billing_day integer)
returns date language sql immutable set search_path = '' as $$
  select case cycle
    when 'Weekly' then due + 7
    else (
      select (first + least(billing_day, extract(day from first + interval '1 month - 1 day')::int) - 1)::date
      from (select (date_trunc('month', due::timestamp)
        + case cycle when 'Yearly' then interval '1 year' when 'Quarterly' then interval '3 months' else interval '1 month' end)::date as first) m
    )
  end
$$;

-- Books every subscription payment that is due, on its own date, and moves the subscription on.
-- Both happen together or not at all, and two devices that call it at once book each payment once.
create or replace function public.post_due_subscriptions(today date)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  sub record;
  due date;
  last_day date := least(today, current_date + 1);
  added integer;
  total integer := 0;
begin
  for sub in
    select * from public.subscriptions
    where user_id::text = (select auth.uid())::text and next_date is not null and amount > 0
    order by id for update
  loop
    due := sub.next_date::date;
    while due <= last_day loop
      insert into public.expenses (user_id, amount, category, description, date, subscription_id)
      values (sub.user_id, sub.amount, coalesce(sub.category, 'Other'), sub.name, due, sub.id::text)
      on conflict do nothing;
      get diagnostics added = row_count;
      total := total + added;
      due := public.next_due(due, sub.cycle, coalesce(sub.billing_day, extract(day from due)::int));
    end loop;
    if due <> sub.next_date::date then
      update public.subscriptions set next_date = due where id = sub.id;
    end if;
  end loop;
  return total;
end $$;

-- Counts one advisor question. False means the person has used today's questions.
create or replace function public.take_ai_turn()
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  used integer;
begin
  if auth.uid() is null then return false; end if;
  insert into public.ai_usage as u (user_id, day, turns) values (auth.uid(), current_date, 1)
    on conflict (user_id, day) do update set turns = u.turns + 1 where u.turns < 15
    returning turns into used;
  return used is not null;
end $$;

revoke execute on function public.post_due_subscriptions(date), public.take_ai_turn(), public.next_due(date, text, integer) from public, anon;
grant execute on function public.post_due_subscriptions(date), public.take_ai_turn(), public.next_due(date, text, integer) to authenticated;
