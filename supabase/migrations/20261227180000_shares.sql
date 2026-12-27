-- Bills that are split with friends: one row for each person's share. Can be run more than once.
-- Nothing that exists is changed.
create table if not exists public.shares (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  person text not null check (length(btrim(person)) between 1 and 80),
  amount numeric not null check (amount > 0),
  owed_to_me boolean not null default true, -- false: this person paid, and is owed the amount
  note text,
  date date,
  settled boolean not null default false,
  client_id uuid,
  created_at timestamptz not null default now()
);
-- A bill that is sent twice, because the connection dropped, is stored once.
create unique index if not exists shares_client on public.shares (user_id, client_id);

-- Private rows, as in every other table
alter table public.shares enable row level security;
revoke all on public.shares from anon;
grant select, insert, update, delete on public.shares to authenticated;
drop policy if exists "Own rows only" on public.shares;
create policy "Own rows only" on public.shares for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
