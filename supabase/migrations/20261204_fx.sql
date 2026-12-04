-- Live currency conversion: keep what was actually paid (amount + currency) and the rate used,
-- while amount_cents / currency stay in the group's currency so balances are unchanged.
alter table public.expenses
  add column if not exists orig_amount_cents integer,
  add column if not exists orig_currency text,
  add column if not exists fx_rate numeric,
  add column if not exists fx_date date,
  add column if not exists fx_source text;

alter table public.expenses add constraint expenses_fx_complete check (
  (orig_currency is null and orig_amount_cents is null and fx_rate is null)
  or (orig_currency is not null and orig_amount_cents > 0 and fx_rate > 0)
);

-- New overload with p_fx (no default, so 10-arg calls from the previous app version still resolve to the old one).
-- p_fx: null, or {"amount_cents": int, "currency": text, "rate": number, "date": "YYYY-MM-DD", "source": text}
create or replace function public.save_group_expense(
  p_group uuid, p_id uuid, p_description text, p_amount_cents integer, p_currency text, p_category text,
  p_paid_by uuid, p_split_type text, p_spent_on date, p_splits jsonb, p_fx jsonb
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid;
  v_sum integer;
  v_me uuid;
  v_oc integer := nullif(p_fx->>'amount_cents', '')::int;
  v_ocur text := upper(nullif(p_fx->>'currency', ''));
  v_rate numeric := nullif(p_fx->>'rate', '')::numeric;
  v_date date := nullif(p_fx->>'date', '')::date;
  v_src text := left(nullif(p_fx->>'source', ''), 64);
begin
  select coalesce(sum((s->>'share_cents')::int), 0) into v_sum from jsonb_array_elements(p_splits) s;
  if v_sum <> p_amount_cents then
    raise exception 'Splits (%) must add up to the total (%)', v_sum, p_amount_cents;
  end if;
  if v_ocur is not null and v_ocur = upper(p_currency) then
    v_oc := null; v_ocur := null; v_rate := null; v_date := null; v_src := null;
  end if;
  if v_ocur is not null and abs(round(v_oc * v_rate) - p_amount_cents) > 1 then
    raise exception 'Converted amount does not match % × %', v_oc, v_rate;
  end if;
  select id into v_me from public.members where group_id = p_group and user_id = auth.uid();

  if p_id is null then
    insert into public.expenses (group_id, description, amount_cents, currency, category, paid_by, split_type, spent_on, created_by,
      orig_amount_cents, orig_currency, fx_rate, fx_date, fx_source)
    values (p_group, p_description, p_amount_cents, p_currency, p_category, p_paid_by, p_split_type, p_spent_on, v_me,
      v_oc, v_ocur, v_rate, v_date, v_src)
    returning id into v_id;
  else
    update public.expenses set description = p_description, amount_cents = p_amount_cents, currency = p_currency,
      category = p_category, paid_by = p_paid_by, split_type = p_split_type, spent_on = p_spent_on,
      orig_amount_cents = v_oc, orig_currency = v_ocur, fx_rate = v_rate, fx_date = v_date, fx_source = v_src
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

revoke execute on function public.save_group_expense(uuid,uuid,text,integer,text,text,uuid,text,date,jsonb,jsonb) from anon, public;
grant execute on function public.save_group_expense(uuid,uuid,text,integer,text,text,uuid,text,date,jsonb,jsonb) to authenticated;
