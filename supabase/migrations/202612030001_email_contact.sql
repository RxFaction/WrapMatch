-- Apply before deploying the updated Edge Function, then deploy the frontend.
-- Older clients omit the new optional RPC arguments and keep email sharing off.
begin;
alter table public.profiles
  add column email_address text not null default '',
  add column share_email boolean not null default false,
  add constraint profile_email_shape check(email_address = '' or (
    length(email_address) <= 254
    and email_address !~ '[[:space:][:cntrl:]]'
    and email_address ~ '^[^@]+@[^@]+[.][^@]+$'
  )),
  add constraint profile_email_consent check(not share_email or email_address <> '');

drop function public.create_profile(text,text,boolean,boolean,text[],text[],text[],text[],integer,text,text,text,boolean,text,boolean,text[],text[]);

create function public.create_profile(
  p_hash text, p_display_name text, p_adult_confirmed boolean, p_participating boolean,
  p_top_artists text[], p_song_titles text[], p_song_artists text[], p_genres text[],
  p_listening_minutes integer, p_country text, p_region text, p_city text,
  p_display_location boolean, p_instagram_handle text, p_share_contact boolean,
  p_artists text[], p_songs text[],
  p_email_address text default '', p_share_email boolean default false
) returns uuid language plpgsql security definer set search_path=public as $$
declare settings app_settings; result uuid;
begin
  select * into settings from app_settings where id=true for update;
  if not found then raise exception 'Signup configuration unavailable'; end if;
  if settings.signups_paused or (select count(*) from profiles)>=settings.max_profiles then raise exception 'Signups are currently paused'; end if;
  if p_participating is distinct from true then raise exception 'Choose participation to create a matching profile'; end if;
  insert into profiles(token_hash,display_name,adult_confirmed,participating,top_artists,song_titles,song_artists,genres,listening_minutes,country,region,city,display_location,instagram_handle,share_contact,artist_keys,song_keys,email_address,share_email)
  values(p_hash,p_display_name,p_adult_confirmed,p_participating,p_top_artists,p_song_titles,p_song_artists,p_genres,p_listening_minutes,p_country,p_region,p_city,p_display_location,p_instagram_handle,p_share_contact,p_artists,p_songs,p_email_address,p_share_email)
  returning id into result;
  return result;
end $$;

revoke all on function public.create_profile(text,text,boolean,boolean,text[],text[],text[],text[],integer,text,text,text,boolean,text,boolean,text[],text[],text,boolean) from public,anon,authenticated;
grant execute on function public.create_profile(text,text,boolean,boolean,text[],text[],text[],text[],integer,text,text,text,boolean,text,boolean,text[],text[],text,boolean) to service_role;
-- match_candidates deliberately continues to exclude ALL contact columns.
notify pgrst, 'reload schema';
commit;
