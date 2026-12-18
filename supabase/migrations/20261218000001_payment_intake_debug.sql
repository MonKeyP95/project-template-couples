-- TEMPORARY: records every request to /api/payments (accepted or not) so we
-- can see what MacroDroid actually sends. No read policy: only the SQL editor
-- sees it. Drop table and function once the phone works.
--
-- Idempotent: safe to paste-and-run multiple times.

create table if not exists public.payment_intake_debug (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  result text not null,
  auth_start text,
  content_type text,
  body text
);

alter table public.payment_intake_debug enable row level security;

create or replace function public.log_payment_attempt(
  p_result text,
  p_auth_start text,
  p_content_type text,
  p_body text
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into payment_intake_debug (result, auth_start, content_type, body)
  values (p_result, p_auth_start, p_content_type, left(p_body, 2000));
$$;

revoke all on function public.log_payment_attempt(text, text, text, text) from public;
grant execute on function public.log_payment_attempt(text, text, text, text) to anon, authenticated;
