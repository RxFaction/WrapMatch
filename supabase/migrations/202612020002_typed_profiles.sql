-- Apply with the updated Edge Function during a maintenance window.
-- Existing IDs, token hashes, timestamps and indexed normalization keys are retained.
-- Keep the original migration unchanged: it may already be recorded on a live project.
begin;

do $$ begin
  if exists(select 1 from public.profiles where active is distinct from (profile->>'participating')::boolean) then
    raise exception 'Existing participation fields disagree; resolve before migrating';
  end if;
end $$;

drop function public.match_candidates(text[],text[],uuid,integer);
drop function public.create_profile(text,jsonb,text[],text[]);

alter table public.profiles rename column active to participating;
alter table public.profiles
  add column display_name text,
  add column adult_confirmed boolean,
  add column top_artists text[],
  add column song_titles text[],
  add column song_artists text[],
  add column genres text[],
  add column listening_minutes integer,
  add column country text,
  add column region text,
  add column city text,
  add column display_location boolean,
  add column instagram_handle text,
  add column share_contact boolean;

update public.profiles set
  display_name=profile->>'name',
  adult_confirmed=(profile->>'adult')::boolean,
  top_artists=array(select value from jsonb_array_elements_text(profile->'artists') with ordinality as a(value,rank) order by rank),
  song_titles=array(select s->>'title' from jsonb_array_elements(profile->'songs') with ordinality as songs(s,rank) order by rank),
  song_artists=array(select s->>'artist' from jsonb_array_elements(profile->'songs') with ordinality as songs(s,rank) order by rank),
  genres=array(select value from jsonb_array_elements_text(profile->'genres') with ordinality as g(value,rank) order by rank),
  listening_minutes=(profile->>'minutes')::integer,
  country=profile->>'country',
  region=profile->>'region',
  city=profile->>'city',
  display_location=(profile->>'showLocation')::boolean,
  instagram_handle=profile->>'instagram',
  share_contact=(profile->>'shareContact')::boolean;

-- Fail and roll back if an existing row has invalid required data, rather than
-- silently discarding or inventing values to make it fit the new schema.
create function public.profile_text_list_valid(items text[], min_size integer, max_size integer, max_length integer, allow_blanks boolean)
returns boolean language sql immutable set search_path=public as $$
  select items is not null
    and cardinality(items) between min_size and max_size
    and coalesce(array_ndims(items),1)=1 and coalesce(array_lower(items,1),1)=1
    and not exists (select 1 from unnest(items) as t(value)
      where value is null or length(value)>max_length or (not allow_blanks and btrim(value)=''))
$$;
revoke all on function public.profile_text_list_valid(text[],integer,integer,integer,boolean) from public,anon,authenticated;
grant execute on function public.profile_text_list_valid(text[],integer,integer,integer,boolean) to service_role;

alter table public.profiles
  alter column display_name set not null,
  alter column adult_confirmed set not null,
  alter column top_artists set not null,
  alter column song_titles set not null,
  alter column song_titles set default '{}',
  alter column song_artists set not null,
  alter column song_artists set default '{}',
  alter column genres set not null,
  alter column genres set default '{}',
  alter column country set not null,
  alter column country set default '',
  alter column region set not null,
  alter column region set default '',
  alter column city set not null,
  alter column city set default '',
  alter column display_location set not null,
  alter column display_location set default false,
  alter column instagram_handle set not null,
  alter column instagram_handle set default '',
  alter column share_contact set not null,
  alter column share_contact set default false,
  add constraint profile_name_length check(length(btrim(display_name)) between 1 and 60),
  add constraint profile_adult_required check(adult_confirmed),
  add constraint profile_artist_list check(public.profile_text_list_valid(top_artists,5,5,120,false)),
  add constraint profile_song_titles check(public.profile_text_list_valid(song_titles,0,5,160,true)),
  add constraint profile_song_artists check(public.profile_text_list_valid(song_artists,0,5,120,true)),
  add constraint profile_song_pairing check(cardinality(song_titles)=cardinality(song_artists)),
  add constraint profile_genre_list check(public.profile_text_list_valid(genres,0,5,80,false)),
  add constraint profile_minutes_range check(listening_minutes between 0 and 527040),
  add constraint profile_location_lengths check(length(country)<=80 and length(region)<=80 and length(city)<=80),
  add constraint profile_location_context check((region='' or country<>'') and (city='' or (region<>'' and country<>''))),
  add constraint profile_instagram_shape check(instagram_handle='' or instagram_handle ~ '^[a-z0-9_]([a-z0-9_.]{0,28}[a-z0-9_])?$'),
  add constraint profile_contact_requires_handle check(not share_contact or instagram_handle<>'');

-- All fields have been backfilled and checked before removing the JSON storage.
alter table public.profiles drop column profile;

create function public.create_profile(
  p_hash text, p_display_name text, p_adult_confirmed boolean, p_participating boolean,
  p_top_artists text[], p_song_titles text[], p_song_artists text[], p_genres text[],
  p_listening_minutes integer, p_country text, p_region text, p_city text,
  p_display_location boolean, p_instagram_handle text, p_share_contact boolean,
  p_artists text[], p_songs text[]
) returns uuid language plpgsql security definer set search_path=public as $$
declare settings app_settings; result uuid;
begin
  select * into settings from app_settings where id=true for update;
  if not found then raise exception 'Signup configuration unavailable'; end if;
  if settings.signups_paused or (select count(*) from profiles)>=settings.max_profiles then raise exception 'Signups are currently paused'; end if;
  if p_participating is distinct from true then raise exception 'Choose participation to create a matching profile'; end if;
  insert into profiles(token_hash,display_name,adult_confirmed,participating,top_artists,song_titles,song_artists,genres,listening_minutes,country,region,city,display_location,instagram_handle,share_contact,artist_keys,song_keys)
  values(p_hash,p_display_name,p_adult_confirmed,p_participating,p_top_artists,p_song_titles,p_song_artists,p_genres,p_listening_minutes,p_country,p_region,p_city,p_display_location,p_instagram_handle,p_share_contact,p_artists,p_songs)
  returning id into result;
  return result;
end $$;

-- Only matching evidence, never Instagram or management-token hashes.
create function public.match_candidates(keys text[], songs text[], own_id uuid, cap integer)
returns table(id uuid,display_name text,adult_confirmed boolean,participating boolean,top_artists text[],song_titles text[],song_artists text[],genres text[],listening_minutes integer,country text,region text,city text,display_location boolean)
language sql stable security definer set search_path=public as $$
  select p.id,p.display_name,p.adult_confirmed,p.participating,p.top_artists,p.song_titles,p.song_artists,p.genres,p.listening_minutes,p.country,p.region,p.city,p.display_location
  from profiles p
  where p.participating and p.id<>own_id and (p.artist_keys && keys or p.song_keys && songs)
  order by p.created_at,p.id limit least(cap,300)
$$;
revoke all on function public.create_profile(text,text,boolean,boolean,text[],text[],text[],text[],integer,text,text,text,boolean,text,boolean,text[],text[]), public.match_candidates(text[],text[],uuid,integer) from public,anon,authenticated;
grant execute on function public.create_profile(text,text,boolean,boolean,text[],text[],text[],text[],integer,text,text,text,boolean,text,boolean,text[],text[]), public.match_candidates(text[],text[],uuid,integer) to service_role;

-- RLS, table privileges and the existing GIN indexes survive ALTER TABLE.
notify pgrst, 'reload schema';
commit;
