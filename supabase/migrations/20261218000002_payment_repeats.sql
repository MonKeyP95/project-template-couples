-- Repeats: Google Wallet re-posts its older payment notifications every time
-- a new payment arrives, and MacroDroid sends each one again. The phone now
-- sends the notification's id ({not_id}); a payment whose id this user sent in
-- the last two days is stored with is_repeat = true, never dropped, so a wrong
-- id can not lose a real payment.
--
-- dismissed_at: dismissing hides a row instead of deleting it, so a repeat
-- that arrives after its original was added or dismissed is still recognised.
--
-- Idempotent: safe to paste-and-run multiple times.

alter table public.payment_inbox add column if not exists notif_id text;
alter table public.payment_inbox add column if not exists is_repeat boolean not null default false;
alter table public.payment_inbox add column if not exists dismissed_at timestamptz;

drop policy if exists payment_inbox_update on public.payment_inbox;
create policy payment_inbox_update on public.payment_inbox
  for update to authenticated
  using (public.is_trip_workspace_member(trip_id))
  with check (public.is_trip_workspace_member(trip_id));

drop function if exists public.capture_payment(text, text, text, text, date, time, integer, text, text);

create or replace function public.capture_payment(
  p_token_hash text,
  p_source text,
  p_title text,
  p_text text,
  p_local_date date,
  p_local_time time default null,
  p_amount_cents integer default null,
  p_currency text default null,
  p_merchant text default null,
  p_notif_id text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
  v_trip uuid;
  v_repeat boolean;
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

  v_repeat := p_notif_id is not null and exists (
    select 1 from payment_inbox
    where paid_by = v_user
      and notif_id = p_notif_id
      and received_at > now() - interval '2 days'
  );

  insert into payment_inbox
    (trip_id, paid_by, source, raw_title, raw_text, amount_cents, currency, merchant,
     local_date, local_time, notif_id, is_repeat)
  values
    (v_trip, v_user, p_source, coalesce(p_title, ''), coalesce(p_text, ''),
     p_amount_cents, p_currency, p_merchant, p_local_date, p_local_time,
     p_notif_id, v_repeat);
  return case when v_repeat then 'stored_repeat' else 'stored' end;
end;
$$;

revoke all on function public.capture_payment(text, text, text, text, date, time, integer, text, text, text) from public;
grant execute on function public.capture_payment(text, text, text, text, date, time, integer, text, text, text) to anon, authenticated;
