-- The wish list: things that wait some days before they are bought. Can be run more than once. No existing row is changed.
create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  price numeric not null check (price > 0),
  wait_until date not null,
  state text not null default 'waiting' check (state in ('waiting', 'bought', 'dropped')),
  done_on date, -- the day it was bought or given up
  created_at timestamptz not null default now()
);

-- Private rows, as in every other table
alter table public.wishes enable row level security;
revoke all on public.wishes from anon;
grant select, insert, update, delete on public.wishes to authenticated;
drop policy if exists "Own rows only" on public.wishes;
create policy "Own rows only" on public.wishes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
