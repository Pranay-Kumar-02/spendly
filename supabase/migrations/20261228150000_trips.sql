-- Trips and events with a budget of their own. Can be run more than once. No existing row is changed.
create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  budget numeric not null default 0 check (budget >= 0), -- 0 means without a budget
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  created_at timestamptz not null default now()
);

-- Which trip an expense belongs to. As with accounts there is deliberately no foreign key: an entry that waits
-- offline must not be refused because its trip was deleted meanwhile, and putting a trip back finds its entries again.
alter table public.expenses add column if not exists trip_id uuid;

-- Private rows, as in every other table
alter table public.trips enable row level security;
revoke all on public.trips from anon;
grant select, insert, update, delete on public.trips to authenticated;
drop policy if exists "Own rows only" on public.trips;
create policy "Own rows only" on public.trips for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
