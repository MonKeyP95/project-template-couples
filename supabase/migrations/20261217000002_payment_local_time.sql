-- local_time: the phone's clock when the payment notification came, so the
-- review list shows when you paid even if the phone sent it later (offline).
-- Null when the phone did not send it.
-- capture_payment gains p_local_time; the old signature is dropped first so
-- no second overload is left behind.
--
-- Idempotent: safe to paste-and-run multiple times.

alter table public.payment_inbox add column if not exists local_time time;

drop function if exists public.capture_payment(text, text, text, text, date, integer, text, text);

create or replace function public.capture_payment(
  p_token_hash text,
  p_source text,
  p_title text,
  p_text text,
  p_local_date date,
  p_local_time time default null,
  p_amount_cents integer default null,
  p_currency text default null,
  p_merchant text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
  v_trip uuid;
begin
  select user_id into v_user from payment_tokens where token_hash = p_token_hash;
  if v_user is null then
    return 'bad_token';
  end if;

  -- Same pick as the On the road page: the earliest-starting running trip.
  select t.id into v_trip
  from trips t
  join workspace_members wm on wm.workspace_id = t.workspace_id
  where wm.user_id = v_user
    and t.start_date <= p_local_date
    and t.end_date >= p_local_date
  order by t.start_date
  limit 1;
  if v_trip is null then
    return 'no_trip';
  end if;

  insert into payment_inbox
    (trip_id, paid_by, source, raw_title, raw_text, amount_cents, currency, merchant,
     local_date, local_time)
  values
    (v_trip, v_user, p_source, coalesce(p_title, ''), coalesce(p_text, ''),
     p_amount_cents, p_currency, p_merchant, p_local_date, p_local_time);
  return 'stored';
end;
$$;

revoke all on function public.capture_payment(text, text, text, text, date, time, integer, text, text) from public;
grant execute on function public.capture_payment(text, text, text, text, date, time, integer, text, text) to anon, authenticated;
