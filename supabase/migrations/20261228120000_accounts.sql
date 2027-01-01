-- Accounts with a balance: bank, cash and wallet. Can be run more than once. No existing row is changed.
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  kind text not null default 'Bank' check (kind in ('Bank', 'Cash', 'Wallet')),
  tail text check (tail ~ '^[0-9]{3,4}$'), -- the last digits only, to know the account in a bank message
  balance numeric not null default 0, -- right at the moment below; later entries are added to it by the app
  balance_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Which account an entry belongs to. There is deliberately no foreign key: an entry that waits offline must not be
-- refused because its account was deleted meanwhile, and putting an account back finds its entries again.
alter table public.expenses add column if not exists account_id uuid;
alter table public.income add column if not exists account_id uuid;

-- Private rows, as in every other table
alter table public.accounts enable row level security;
revoke all on public.accounts from anon;
grant select, insert, update, delete on public.accounts to authenticated;
drop policy if exists "Own rows only" on public.accounts;
create policy "Own rows only" on public.accounts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
