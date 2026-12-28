-- Insurance, papers, warranties and deposits with a last day. Can be run more than once. No existing row is changed.
create table if not exists public.renewals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  kind text not null default 'Other',
  end_date date not null,
  amount numeric not null default 0 check (amount >= 0),
  note text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now()
);

-- Private rows, as in every other table
alter table public.renewals enable row level security;
revoke all on public.renewals from anon;
grant select, insert, update, delete on public.renewals to authenticated;
drop policy if exists "Own rows only" on public.renewals;
create policy "Own rows only" on public.renewals for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
