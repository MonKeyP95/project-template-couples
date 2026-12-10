-- previous_md: the text an AI rewrite replaced, so "discard" can bring it back.
-- Null when there is nothing to go back to.
--
-- Idempotent: safe to paste-and-run multiple times.

alter table public.trip_summaries add column if not exists previous_md text;
alter table public.couple_summaries add column if not exists previous_md text;
