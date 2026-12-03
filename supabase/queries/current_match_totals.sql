-- Run in the Supabase SQL Editor as the project owner. Read-only; no migration.
-- CURRENT eligible worldwide pairs, not lifetime matches returned by the API.
-- Each pair is counted once (A/B and B/A are the same pair).
-- Uses the same stored normalized artist keys and two-artist threshold as matching.
-- Includes all eligible pairs, before the API's candidate limit and top-five cutoff.
-- Edits, withdrawal and deletion can reduce these totals.
with artist_members as (
  select distinct p.id, artist.key
  from public.profiles p
  cross join lateral unnest(p.artist_keys) as artist(key)
  where p.participating and artist.key <> ''
), eligible_pairs as (
  select a.id as first_id, b.id as second_id
  from artist_members a
  join artist_members b on a.key = b.key and a.id < b.id
  group by a.id, b.id
  having count(*) >= 2
), matched_people as (
  select first_id as id from eligible_pairs
  union
  select second_id as id from eligible_pairs
)
select
  (select count(*) from public.profiles) as saved_profiles,
  (select count(*) from public.profiles where participating) as participating_profiles,
  (select count(*) from eligible_pairs) as current_unique_qualifying_pairs,
  (select count(*) from matched_people) as participants_with_a_qualifying_match;
