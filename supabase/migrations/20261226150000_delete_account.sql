-- Lets a signed-in person delete their own account with everything in it. Can be run more than once.
-- Running this file deletes nothing.

-- Ties each person's rows to the account where that was missing. Without it, a device that is still signed in
-- could save something for an account that is gone. Rows that already exist are left as they are.
do $$
declare
  tab text;
begin
  foreach tab in array array['settings', 'budgets', 'expenses', 'income', 'goals', 'bills', 'creditcards',
                             'emergency', 'subscriptions', 'networth', 'ai_usage']
  loop
    if not exists (select 1 from pg_constraint
                   where contype = 'f' and conrelid = format('public.%I', tab)::regclass and confrelid = 'auth.users'::regclass) then
      execute format('alter table public.%I add constraint %I foreign key (%I) references auth.users (id) on delete cascade not valid',
        tab, tab || '_account', case when tab in ('settings', 'budgets') then 'id' else 'user_id' end);
    end if;
  end loop;
end $$;

-- Empties every table that is tied to accounts, also the ones only the first version used, for the person who
-- asks and for nobody else. Then it removes the account. All of it happens, or nothing.
create or replace function public.delete_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  person uuid := auth.uid();
  part record;
begin
  if person is null then raise exception 'not signed in' using errcode = '42501'; end if;
  for part in
    select c.conrelid::regclass as tab, a.attname as owner
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.connamespace = 'public'::regnamespace
  loop
    execute format('delete from %s where %I = $1', part.tab, part.owner) using person;
  end loop;
  delete from auth.users as u where u.id = person;
end $$;

revoke execute on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
