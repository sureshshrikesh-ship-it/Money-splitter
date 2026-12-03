-- Groups: turn the single Barcelona trip into any number of shareable groups.
-- Each group has its own members, expenses, splits and payments. People join a group by opening its
-- invite link. Existing data moves into a first group called "Barcelona".

-- 1. Groups -------------------------------------------------------------------------------------------
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 60),
  emoji text not null default '✈️',
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  invite_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 20),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists groups_created_by_idx on public.groups(created_by);

-- 2. Scope every table to a group --------------------------------------------------------------------
alter table public.members add column if not exists group_id uuid references public.groups(id) on delete cascade;
alter table public.members add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table public.members alter column email drop not null;
alter table public.members drop constraint if exists members_email_key;

alter table public.expenses add column if not exists group_id uuid references public.groups(id) on delete cascade;
alter table public.expense_splits add column if not exists group_id uuid references public.groups(id) on delete cascade;
alter table public.settlements add column if not exists group_id uuid references public.groups(id) on delete cascade;

-- 3. Move existing data into a "Barcelona" group owned by the first member -----------------------------
do $$
declare
  g uuid;
  owner uuid;
begin
  if exists (select 1 from public.members where group_id is null) then
    select u.id into owner
    from public.members m join auth.users u on lower(u.email) = lower(m.email)
    order by m.created_at limit 1;

    insert into public.groups (name, emoji, currency, created_by)
    values ('Barcelona', '🇪🇸', 'EUR', owner) returning id into g;

    update public.members m set group_id = g,
      user_id = (select u.id from auth.users u where lower(u.email) = lower(m.email) limit 1)
    where m.group_id is null;
    update public.expenses set group_id = g where group_id is null;
    update public.expense_splits set group_id = g where group_id is null;
    update public.settlements set group_id = g where group_id is null;
  end if;
end $$;

alter table public.members alter column group_id set not null;
alter table public.expenses alter column group_id set not null;
alter table public.expense_splits alter column group_id set not null;
alter table public.settlements alter column group_id set not null;

-- One row per person per group; emails unique within a group.
create unique index if not exists members_group_user_key on public.members(group_id, user_id);
create unique index if not exists members_group_email_key on public.members(group_id, lower(email)) where email is not null;
create unique index if not exists members_id_group_key on public.members(id, group_id);
create unique index if not exists expenses_id_group_key on public.expenses(id, group_id);
create index if not exists members_user_idx on public.members(user_id);
create index if not exists expenses_group_idx on public.expenses(group_id, spent_on desc);
create index if not exists expense_splits_group_idx on public.expense_splits(group_id);
create index if not exists settlements_group_idx on public.settlements(group_id);

-- Nobody can point an expense, split or payment at someone from another group.
alter table public.expenses add constraint expenses_paid_by_same_group
  foreign key (paid_by, group_id) references public.members(id, group_id);
alter table public.expense_splits add constraint expense_splits_expense_same_group
  foreign key (expense_id, group_id) references public.expenses(id, group_id) on delete cascade;
alter table public.expense_splits add constraint expense_splits_member_same_group
  foreign key (member_id, group_id) references public.members(id, group_id);
alter table public.settlements add constraint settlements_from_same_group
  foreign key (from_member, group_id) references public.members(id, group_id);
alter table public.settlements add constraint settlements_to_same_group
  foreign key (to_member, group_id) references public.members(id, group_id);

-- 4. Access rules --------------------------------------------------------------------------------------
create or replace function public.is_group_member(gid uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.group_id = gid and m.user_id = (select auth.uid())
  );
$$;
revoke execute on function public.is_group_member(uuid) from anon, public;
grant execute on function public.is_group_member(uuid) to authenticated;

alter table public.groups enable row level security;

create policy "groups read" on public.groups for select to authenticated
  using ((select public.is_group_member(id)));
create policy "groups update" on public.groups for update to authenticated
  using ((select public.is_group_member(id))) with check ((select public.is_group_member(id)));

-- The old policies let any member see everything. Rewrite them to be per group.
alter policy "members all" on public.members
  using ((select public.is_group_member(group_id))) with check ((select public.is_group_member(group_id)));
alter policy "expenses all" on public.expenses
  using ((select public.is_group_member(group_id))) with check ((select public.is_group_member(group_id)));
alter policy "splits all" on public.expense_splits
  using ((select public.is_group_member(group_id))) with check ((select public.is_group_member(group_id)));
alter policy "settlements all" on public.settlements
  using ((select public.is_group_member(group_id))) with check ((select public.is_group_member(group_id)));

-- Members can add people by name (and optional email), and rename them, but can't link accounts:
-- an account is linked only by that person opening the invite link themselves.
revoke all on public.groups from anon, authenticated;
grant select on public.groups to authenticated;
grant update (name, emoji, currency) on public.groups to authenticated;
revoke insert, update on public.members from authenticated;
grant insert (group_id, name, email, emoji) on public.members to authenticated;
grant update (name, email, emoji) on public.members to authenticated;

-- The single-trip bootstrap is gone: groups are created with create_group() instead.
revoke execute on function public.join_if_first(text) from authenticated;

-- 5. Group functions -----------------------------------------------------------------------------------
create or replace function public.member_emoji(n integer)
returns text language sql immutable set search_path = ''
as $$ select (array['😎','🥘','🍷','⚽','🏖️','🎸','🌞','🦜','🐙','🙂'])[1 + (n % 10)] $$;

-- Create a group with the caller as its first member.
create or replace function public.create_group(p_name text, p_emoji text, p_currency text, p_display_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  e text := lower(coalesce(auth.jwt() ->> 'email', ''));
  g uuid;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  insert into public.groups (name, emoji, currency, created_by)
  values (trim(p_name), coalesce(nullif(trim(p_emoji), ''), '✈️'), upper(coalesce(nullif(trim(p_currency), ''), 'EUR')), uid)
  returning id into g;
  insert into public.members (group_id, user_id, email, name, emoji)
  values (g, uid, nullif(e, ''), coalesce(nullif(trim(p_display_name), ''), split_part(e, '@', 1)), public.member_emoji(0));
  return g;
end;
$$;

-- Join the group behind an invite code. If someone already added you by email (or by your exact
-- name, with no email), you take over that spot so past expenses stay yours.
create or replace function public.join_group(p_code text, p_display_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  e text := lower(coalesce(auth.jwt() ->> 'email', ''));
  nm text := coalesce(nullif(trim(p_display_name), ''), split_part(lower(coalesce(auth.jwt() ->> 'email', '')), '@', 1));
  g uuid;
  spot uuid;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select id into g from public.groups where invite_code = trim(p_code);
  if g is null then raise exception 'This invite link is not valid any more. Ask for a new one.'; end if;
  if exists (select 1 from public.members where group_id = g and user_id = uid) then return g; end if;

  select id into spot from public.members
  where group_id = g and user_id is null and e <> '' and lower(email) = e
  order by created_at limit 1;
  if spot is null then
    select id into spot from public.members
    where group_id = g and user_id is null and email is null and lower(name) = lower(nm)
    order by created_at limit 1;
  end if;

  if spot is not null then
    update public.members set user_id = uid, email = coalesce(email, nullif(e, '')) where id = spot;
  else
    insert into public.members (group_id, user_id, email, name, emoji)
    values (g, uid, nullif(e, ''), nm, public.member_emoji((select count(*)::int from public.members where group_id = g)));
  end if;
  return g;
end;
$$;

-- What an invite link shows before you join (only the group's name and size).
create or replace function public.invite_preview(p_code text)
returns table (name text, emoji text, member_count integer)
language sql stable security definer set search_path = ''
as $$
  select g.name, g.emoji, (select count(*)::int from public.members m where m.group_id = g.id)
  from public.groups g where g.invite_code = trim(p_code);
$$;

-- Make a new invite link (the old one stops working).
create or replace function public.reset_invite_code(p_group uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare c text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 20);
begin
  if not public.is_group_member(p_group) then raise exception 'Not a member of this group'; end if;
  update public.groups set invite_code = c where id = p_group;
  return c;
end;
$$;

-- Leave a group. Your spot (and anything you paid or owe) stays, it's just unlinked from your account.
create or replace function public.leave_group(p_group uuid)
returns void
language sql security definer set search_path = ''
as $$
  update public.members set user_id = null where group_id = p_group and user_id = auth.uid();
$$;

-- Save an expense and its splits in one transaction (insert or update), inside one group.
create or replace function public.save_group_expense(
  p_group uuid, p_id uuid, p_description text, p_amount_cents integer, p_currency text, p_category text,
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
  select id into v_me from public.members where group_id = p_group and user_id = auth.uid();

  if p_id is null then
    insert into public.expenses (group_id, description, amount_cents, currency, category, paid_by, split_type, spent_on, created_by)
    values (p_group, p_description, p_amount_cents, p_currency, p_category, p_paid_by, p_split_type, p_spent_on, v_me)
    returning id into v_id;
  else
    update public.expenses set description = p_description, amount_cents = p_amount_cents, currency = p_currency,
      category = p_category, paid_by = p_paid_by, split_type = p_split_type, spent_on = p_spent_on
    where id = p_id and group_id = p_group returning id into v_id;
    if v_id is null then raise exception 'Expense not found'; end if;
    update public.expense_splits set share_cents = 0, percent = null
    where expense_id = v_id
      and member_id not in (select (s->>'member_id')::uuid from jsonb_array_elements(p_splits) s);
  end if;

  insert into public.expense_splits (group_id, expense_id, member_id, share_cents, percent)
  select p_group, v_id, (s->>'member_id')::uuid, (s->>'share_cents')::int, nullif(s->>'percent','')::numeric
  from jsonb_array_elements(p_splits) s
  on conflict (expense_id, member_id) do update
    set share_cents = excluded.share_cents, percent = excluded.percent;

  return v_id;
end;
$$;

revoke execute on function public.save_expense(uuid,text,integer,text,text,uuid,text,date,jsonb) from authenticated;
revoke execute on function public.member_emoji(integer) from anon, public;
revoke execute on function public.create_group(text,text,text,text) from anon, public;
revoke execute on function public.join_group(text,text) from anon, public;
revoke execute on function public.reset_invite_code(uuid) from anon, public;
revoke execute on function public.leave_group(uuid) from anon, public;
revoke execute on function public.save_group_expense(uuid,uuid,text,integer,text,text,uuid,text,date,jsonb) from anon, public;
revoke execute on function public.invite_preview(text) from public;
grant execute on function public.member_emoji(integer) to authenticated;
grant execute on function public.create_group(text,text,text,text) to authenticated;
grant execute on function public.join_group(text,text) to authenticated;
grant execute on function public.reset_invite_code(uuid) to authenticated;
grant execute on function public.leave_group(uuid) to authenticated;
grant execute on function public.save_group_expense(uuid,uuid,text,integer,text,text,uuid,text,date,jsonb) to authenticated;
grant execute on function public.invite_preview(text) to anon, authenticated;

-- Retire the single-trip membership check (no policy uses it any more).
revoke execute on function public.is_member() from authenticated;
