-- Milk, newspaper, maid and others who come to the home and are paid at the end of the month.
-- Can be run more than once. No existing row is changed.
create table if not exists public.helpers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  kind text not null default 'Other',
  monthly boolean not null default false, -- true: a pay for the month. false: a price for each piece or litre
  amount numeric not null check (amount > 0),
  usual numeric not null default 1 check (usual >= 0), -- how much comes on an ordinary day
  free_days numeric not null default 0 check (free_days between 0 and 31), -- days off a month without a deduction
  start_date date not null default current_date,
  days jsonb not null default '{}'::jsonb check (jsonb_typeof(days) = 'object'), -- only days that were not as usual: {"2026-12-05": 0}
  paid jsonb not null default '{}'::jsonb check (jsonb_typeof(paid) = 'object'), -- what was paid for a month: {"2026-11": 1860}
  created_at timestamptz not null default now()
);

-- Private rows, as in every other table
alter table public.helpers enable row level security;
revoke all on public.helpers from anon;
grant select, insert, update, delete on public.helpers to authenticated;
drop policy if exists "Own rows only" on public.helpers;
create policy "Own rows only" on public.helpers for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
