-- Barcelona Splitter schema. Run once in the Supabase SQL editor (or as a migration).

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  emoji text not null default '🙂',
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  description text not null,
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'EUR',
  category text not null default 'other',
  paid_by uuid not null references public.members(id) on delete restrict,
  split_type text not null default 'equal' check (split_type in ('equal','percent','exact')),
  spent_on date not null default current_date,
  created_by uuid references public.members(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.expense_splits (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete restrict,
  share_cents integer not null check (share_cents >= 0),
  percent numeric(6,3),
  primary key (expense_id, member_id)
);

create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  from_member uuid not null references public.members(id) on delete restrict,
  to_member uuid not null references public.members(id) on delete restrict,
  amount_cents integer not null check (amount_cents > 0),
  note text,
  created_at timestamptz not null default now(),
  check (from_member <> to_member)
);

create index if not exists expense_splits_member_idx on public.expense_splits(member_id);
create index if not exists expenses_paid_by_idx on public.expenses(paid_by);
create index if not exists expenses_created_by_idx on public.expenses(created_by);
create index if not exists settlements_from_idx on public.settlements(from_member);
create index if not exists settlements_to_idx on public.settlements(to_member);

-- Only people whose login email is in `members` can see or change anything.
create or replace function public.is_member()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- Bootstrap: the very first person to sign in becomes a member automatically.
-- After that, members add the other travellers from the "Trip members" screen.
create or replace function public.join_if_first(display_name text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare e text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if e = '' then return false; end if;
  if exists (select 1 from public.members where lower(email) = e) then return true; end if;
  if exists (select 1 from public.members) then return false; end if;
  insert into public.members (email, name) values (e, coalesce(nullif(trim(display_name), ''), split_part(e, '@', 1)));
  return true;
end;
$$;

revoke execute on function public.join_if_first(text) from anon, public;
grant execute on function public.join_if_first(text) to authenticated;
revoke execute on function public.is_member() from anon, public;
grant execute on function public.is_member() to authenticated;

alter table public.members enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;
alter table public.settlements enable row level security;

drop policy if exists "members all" on public.members;
create policy "members all" on public.members for all to authenticated
  using ((select public.is_member())) with check ((select public.is_member()));

drop policy if exists "expenses all" on public.expenses;
create policy "expenses all" on public.expenses for all to authenticated
  using ((select public.is_member())) with check ((select public.is_member()));

drop policy if exists "splits all" on public.expense_splits;
create policy "splits all" on public.expense_splits for all to authenticated
  using ((select public.is_member())) with check ((select public.is_member()));

drop policy if exists "settlements all" on public.settlements;
create policy "settlements all" on public.settlements for all to authenticated
  using ((select public.is_member())) with check ((select public.is_member()));

-- Save an expense and its splits in one transaction (insert or update).
create or replace function public.save_expense(
  p_id uuid, p_description text, p_amount_cents integer, p_currency text, p_category text,
  p_paid_by uuid, p_split_type text, p_spent_on date, p_splits jsonb
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid;
  v_sum integer;
  v_me uuid;
begin
  select coalesce(sum((s->>'share_cents')::int), 0) into v_sum from jsonb_array_elements(p_splits) s;
  if v_sum <> p_amount_cents then
    raise exception 'Splits (%) must add up to the total (%)', v_sum, p_amount_cents;
  end if;
  select id into v_me from public.members where lower(email) = lower(auth.jwt() ->> 'email');

  if p_id is null then
    insert into public.expenses (description, amount_cents, currency, category, paid_by, split_type, spent_on, created_by)
    values (p_description, p_amount_cents, p_currency, p_category, p_paid_by, p_split_type, p_spent_on, v_me)
    returning id into v_id;
  else
    update public.expenses set description = p_description, amount_cents = p_amount_cents, currency = p_currency,
      category = p_category, paid_by = p_paid_by, split_type = p_split_type, spent_on = p_spent_on
    where id = p_id returning id into v_id;
    if v_id is null then raise exception 'Expense not found'; end if;
    -- Anyone not in the new split list owes nothing for this expense.
    update public.expense_splits set share_cents = 0, percent = null
    where expense_id = v_id
      and member_id not in (select (s->>'member_id')::uuid from jsonb_array_elements(p_splits) s);
  end if;

  insert into public.expense_splits (expense_id, member_id, share_cents, percent)
  select v_id, (s->>'member_id')::uuid, (s->>'share_cents')::int, nullif(s->>'percent','')::numeric
  from jsonb_array_elements(p_splits) s
  on conflict (expense_id, member_id) do update
    set share_cents = excluded.share_cents, percent = excluded.percent;

  return v_id;
end;
$$;

revoke execute on function public.save_expense(uuid,text,integer,text,text,uuid,text,date,jsonb) from anon, public;
grant execute on function public.save_expense(uuid,text,integer,text,text,uuid,text,date,jsonb) to authenticated;

-- Table access for signed-in users (RLS above decides which rows). Nothing for anonymous visitors.
revoke all on public.members, public.expenses, public.expense_splits, public.settlements from anon;
grant select, insert, update, delete on public.members, public.expenses, public.expense_splits, public.settlements to authenticated;
