-- Vehicles. A fill of fuel is an ordinary expense that also knows the litres and the kilometres.
-- Can be run more than once. No existing row is changed.
create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  kind text not null default 'Car',
  fuel text not null default 'Petrol',
  service_every numeric not null default 0 check (service_every >= 0), -- kilometres between two services, 0 for no reminder
  service_at numeric not null default 0 check (service_at >= 0), -- kilometres at the last service
  created_at timestamptz not null default now()
);

-- As with trips there is deliberately no foreign key: an entry that waits offline must not be refused
-- because its vehicle was deleted meanwhile.
alter table public.expenses add column if not exists vehicle_id uuid;
alter table public.expenses add column if not exists odometer numeric check (odometer >= 0);
alter table public.expenses add column if not exists litres numeric check (litres >= 0);
alter table public.expenses add column if not exists full_tank boolean;

-- Private rows, as in every other table
alter table public.vehicles enable row level security;
revoke all on public.vehicles from anon;
grant select, insert, update, delete on public.vehicles to authenticated;
drop policy if exists "Own rows only" on public.vehicles;
create policy "Own rows only" on public.vehicles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
