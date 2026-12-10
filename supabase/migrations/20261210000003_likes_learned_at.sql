-- likes_learned_at: when this trip's likes were last emitted by the per-trip
-- summary call. Null = never, so the trip is relearned once.
--
-- Idempotent: safe to paste-and-run multiple times.

alter table public.trip_summaries add column if not exists likes_learned_at timestamptz;
