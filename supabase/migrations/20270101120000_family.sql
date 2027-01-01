-- A budget that several people share, each from their own phone. Can be run more than once.
-- Nothing that exists is changed: expenses get one new, empty column, and their rule "Own rows only" stays as it is.
create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 60),
  budget numeric not null default 0 check (budget >= 0 and budget <= 100000000000),
  code text unique,
  code_until timestamptz,
  created_at timestamptz not null default now()
);
-- A person is in one family at most.
create table if not exists public.family_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  id uuid not null unique default gen_random_uuid(), -- what the others see instead of the account
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  owner boolean not null default false,
  categories text[] not null default '{}' check (cardinality(categories) <= 100), -- new expenses of these are shared by themselves
  joined_at timestamptz not null default now()
);
create index if not exists family_members_family on public.family_members (family_id);
alter table public.expenses add column if not exists family_id uuid references public.families (id) on delete set null;
create index if not exists expenses_family on public.expenses (family_id, date) where family_id is not null;

-- Nobody reads or writes the two tables directly. The functions below give each person what is theirs to see.
alter table public.families enable row level security;
alter table public.family_members enable row level security;
revoke all on public.families, public.family_members from anon, authenticated;

-- A family without members goes, and one without its owner gets the next one.
create or replace function public.family_after_leaving()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.families where id = old.family_id for update;
  if not exists (select 1 from public.family_members where family_id = old.family_id) then
    delete from public.families where id = old.family_id;
  elsif old.owner and not exists (select 1 from public.family_members where family_id = old.family_id and owner) then
    update public.family_members set owner = true
    where user_id = (select user_id from public.family_members where family_id = old.family_id order by joined_at, id limit 1);
  end if;
  return null;
end $$;
drop trigger if exists family_after_leaving on public.family_members;
create trigger family_after_leaving after delete on public.family_members for each row execute function public.family_after_leaving();

-- The family of the person who asks, or null. Only the owner sees the code.
create or replace function public.my_family()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', f.id, 'name', f.name, 'budget', f.budget, 'owner', me.owner, 'categories', to_jsonb(me.categories), 'joined_at', me.joined_at,
    'code', case when me.owner and f.code_until > now() then f.code end,
    'code_until', case when me.owner and f.code_until > now() then f.code_until end,
    'members', (select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'owner', m.owner, 'me', m.user_id = me.user_id) order by m.joined_at, m.id)
                from public.family_members m where m.family_id = f.id))
  from public.family_members me join public.families f on f.id = me.family_id
  where me.user_id = (select auth.uid())
$$;

create or replace function public.family_create(family_name text, person text, monthly numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if exists (select 1 from public.family_members where user_id = auth.uid()) then raise exception 'already in a family'; end if;
  insert into public.families (name, budget) values (btrim(family_name), coalesce(monthly, 0)) returning id into made;
  insert into public.family_members (user_id, family_id, name, owner) values (auth.uid(), made, btrim(person), true);
  return public.my_family();
end $$;

-- A new code makes the last one useless. 48 random bits and seven days leave nothing to guess.
create or replace function public.family_invite()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update public.families set code = upper(right(replace(gen_random_uuid()::text, '-', ''), 12)), code_until = now() + interval '7 days'
  where id = (select family_id from public.family_members where user_id = auth.uid() and owner);
  if not found then raise exception 'only the owner can do this' using errcode = '42501'; end if;
  return public.my_family();
end $$;

-- Null when the code is wrong or too old, or when the family is full.
create or replace function public.family_join(invite text, person text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  found_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if exists (select 1 from public.family_members where user_id = auth.uid()) then raise exception 'already in a family'; end if;
  select id into found_id from public.families
  where code = upper(regexp_replace(invite, '[^0-9A-Za-z]', '', 'g')) and code_until > now() for update;
  if found_id is null or (select count(*) from public.family_members where family_id = found_id) >= 12 then return null; end if;
  insert into public.family_members (user_id, family_id, name) values (auth.uid(), found_id, btrim(person));
  return public.my_family();
end $$;

create or replace function public.family_change(family_name text, monthly numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update public.families set name = btrim(family_name), budget = coalesce(monthly, 0)
  where id = (select family_id from public.family_members where user_id = auth.uid() and owner);
  if not found then raise exception 'only the owner can do this' using errcode = '42501'; end if;
  return public.my_family();
end $$;

create or replace function public.family_share(names text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update public.family_members set categories = coalesce(names, '{}') where user_id = auth.uid();
  return public.my_family();
end $$;

-- Without a member the person leaves. The owner can also take somebody out. Their expenses stay their own, and are no longer shared.
create or replace function public.family_leave(member uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me public.family_members;
  gone public.family_members;
begin
  select * into me from public.family_members where user_id = auth.uid();
  if me.user_id is null then return null; end if;
  select * into gone from public.family_members where family_id = me.family_id and id = coalesce(member, me.id);
  if gone.user_id is null then return public.my_family(); end if;
  if gone.user_id <> me.user_id and not me.owner then raise exception 'only the owner can do this' using errcode = '42501'; end if;
  update public.expenses set family_id = null where user_id = gone.user_id and family_id = me.family_id;
  delete from public.family_members where user_id = gone.user_id;
  return public.my_family();
end $$;

-- What the members share, and nothing else of their entries. Somebody who is no member cannot put anything here.
create or replace function public.family_expenses(first_day date, last_day date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.date desc, x.created_at desc), '[]'::jsonb) from (
    select e.id, m.id as member, e.amount, e.category, e.description, e.date::date as date, e.created_at
    from public.family_members me
    join public.family_members m on m.family_id = me.family_id
    join public.expenses e on e.user_id = m.user_id and e.family_id = me.family_id
    where me.user_id = (select auth.uid()) and e.date::date between first_day and last_day
    order by e.date desc, e.created_at desc limit 5000
  ) x
$$;

revoke execute on function public.family_after_leaving(), public.my_family(), public.family_create(text, text, numeric), public.family_invite(),
  public.family_join(text, text), public.family_change(text, numeric), public.family_share(text[]), public.family_leave(uuid), public.family_expenses(date, date) from public, anon;
revoke execute on function public.family_after_leaving() from authenticated;
grant execute on function public.my_family(), public.family_create(text, text, numeric), public.family_invite(),
  public.family_join(text, text), public.family_change(text, numeric), public.family_share(text[]), public.family_leave(uuid), public.family_expenses(date, date) to authenticated;

-- An expense can only be shared with the family that its owner is in. Anything else is stored without a family,
-- so that an entry which waited on a phone, or comes from a backup, is never refused because of it.
create or replace function public.family_only_members()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.family_members where user_id = new.user_id and family_id = new.family_id) then new.family_id := null; end if;
  return new;
end $$;
revoke execute on function public.family_only_members() from public, anon, authenticated;
drop trigger if exists family_only_members on public.expenses;
create trigger family_only_members before insert or update of family_id, user_id on public.expenses
  for each row when (new.family_id is not null) execute function public.family_only_members();
