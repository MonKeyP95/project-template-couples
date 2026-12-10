-- trip_suggestions kind 'own': a plan the couple typed in the guided walk
-- without a day. It waits in the "Our plans" box until dragged onto a day.
--
-- Idempotent: safe to paste-and-run multiple times.

alter table public.trip_suggestions
  drop constraint if exists trip_suggestions_kind_check;
alter table public.trip_suggestions
  add constraint trip_suggestions_kind_check check (kind in ('big', 'small', 'own'));
