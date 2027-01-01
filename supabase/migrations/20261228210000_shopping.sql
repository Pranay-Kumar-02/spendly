-- The shopping list: what to buy, what it cost the last times and when. Can be run more than once. No existing row is changed.
create table if not exists public.shopping (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  quantity text not null default '' check (length(quantity) <= 40),
  price numeric not null default 0 check (price >= 0), -- what it cost the last time, 0 when that is not known
  wanted boolean not null default true, -- false: bought, and kept for the next time
  bought jsonb not null default '{}' check (jsonb_typeof(bought) = 'object'), -- day: { price, quantity }
  created_at timestamptz not null default now()
);

-- Private rows, as in every other table
alter table public.shopping enable row level security;
revoke all on public.shopping from anon;
grant select, insert, update, delete on public.shopping to authenticated;
drop policy if exists "Own rows only" on public.shopping;
create policy "Own rows only" on public.shopping for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
