-- Phone-payment inbox (Stage 1): a Google Wallet tap-pay on a trip day waits
-- here until someone adds it as an expense or dismisses it.
-- payment_tokens: one per user, stored hashed; it says who paid.
-- capture_payment: the only writer. Called anonymously by /api/payments; it
-- stores nothing when the token is unknown or no trip runs on that date.
--
-- Idempotent: safe to paste-and-run multiple times.

create table if not exists public.payment_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now()
);

alter table public.payment_tokens enable row level security;

drop policy if exists payment_tokens_select on public.payment_tokens;
drop policy if exists payment_tokens_insert on public.payment_tokens;
drop policy if exists payment_tokens_delete on public.payment_tokens;

create policy payment_tokens_select on public.payment_tokens
  for select to authenticated using (user_id = auth.uid());
create policy payment_tokens_insert on public.payment_tokens
  for insert to authenticated with check (user_id = auth.uid());
create policy payment_tokens_delete on public.payment_tokens
  for delete to authenticated using (user_id = auth.uid());

create table if not exists public.payment_inbox (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  paid_by uuid not null references auth.users(id) on delete cascade,
  source text not null,
  raw_title text not null default '',
  raw_text text not null default '',
  amount_cents integer check (amount_cents > 0),
  currency text check (length(currency) = 3),
  merchant text,
  local_date date not null,
  received_at timestamptz not null default now()
);

create index if not exists payment_inbox_trip_idx
  on public.payment_inbox (trip_id, received_at desc);

alter table public.payment_inbox enable row level security;

drop policy if exists payment_inbox_select on public.payment_inbox;
drop policy if exists payment_inbox_delete on public.payment_inbox;

create policy payment_inbox_select on public.payment_inbox
  for select to authenticated using (public.is_trip_workspace_member(trip_id));
create policy payment_inbox_delete on public.payment_inbox
  for delete to authenticated using (public.is_trip_workspace_member(trip_id));

create or replace function public.capture_payment(
  p_token_hash text,
  p_source text,
  p_title text,
  p_text text,
  p_local_date date,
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
    (trip_id, paid_by, source, raw_title, raw_text, amount_cents, currency, merchant, local_date)
  values
    (v_trip, v_user, p_source, coalesce(p_title, ''), coalesce(p_text, ''),
     p_amount_cents, p_currency, p_merchant, p_local_date);
  return 'stored';
end;
$$;

revoke all on function public.capture_payment(text, text, text, text, date, integer, text, text) from public;
grant execute on function public.capture_payment(text, text, text, text, date, integer, text, text) to anon, authenticated;
