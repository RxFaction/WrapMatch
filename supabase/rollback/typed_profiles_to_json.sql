-- MANUAL ROLLBACK ONLY. Never put this file in supabase/migrations.
-- Pause traffic, run this transaction, and redeploy the previous JSON-based Edge Function.
-- Reconstructs JSON from current typed values; preserves IDs, hashes and created_at.
begin;
drop function public.create_profile(text,text,boolean,boolean,text[],text[],text[],text[],integer,text,text,text,boolean,text,boolean,text[],text[]);
drop function public.match_candidates(text[],text[],uuid,integer);
alter table public.profiles add column profile jsonb;
update public.profiles p set profile=jsonb_build_object(
  'name',display_name,'adult',adult_confirmed,'participating',participating,
  'artists',to_jsonb(top_artists),
  'songs',(select coalesce(jsonb_agg(jsonb_build_object('title',s.title,'artist',p.song_artists[s.rank::integer]) order by s.rank),'[]'::jsonb) from unnest(p.song_titles) with ordinality as s(title,rank)),
  'genres',to_jsonb(genres),'minutes',listening_minutes,'country',country,'region',region,'city',city,
  'showLocation',display_location,'instagram',instagram_handle,'shareContact',share_contact
);
alter table public.profiles alter column profile set not null;
alter table public.profiles rename column participating to active;
alter table public.profiles
  drop column display_name, drop column adult_confirmed, drop column top_artists,
  drop column song_titles, drop column song_artists, drop column genres,
  drop column listening_minutes, drop column country, drop column region, drop column city,
  drop column display_location, drop column instagram_handle, drop column share_contact;
drop function public.profile_text_list_valid(text[],integer,integer,integer,boolean);
create function public.create_profile(p_hash text,p_profile jsonb,p_artists text[],p_songs text[]) returns uuid language plpgsql security definer set search_path=public as $$
declare settings app_settings; result uuid;
begin
 select * into settings from app_settings where id=true for update;
 if settings.signups_paused or (select count(*) from profiles)>=settings.max_profiles then raise exception 'Signups are currently paused'; end if;
 insert into profiles(token_hash,profile,artist_keys,song_keys,active) values(p_hash,p_profile,p_artists,p_songs,(p_profile->>'participating')::boolean) returning id into result;
 return result;
end $$;
-- Candidate payload deliberately omits Instagram. The function is callable only by the Edge service role.
create function public.match_candidates(keys text[], songs text[], own_id uuid, cap integer) returns table(id uuid,profile jsonb) language sql stable security definer set search_path=public as $$
 select id, profile - 'instagram' from profiles where active and id<>own_id and (artist_keys && keys or song_keys && songs) order by created_at,id limit least(cap,300)
$$;

revoke all on function public.create_profile(text,jsonb,text[],text[]), public.match_candidates(text[],text[],uuid,integer) from public,anon,authenticated;
grant execute on function public.create_profile(text,jsonb,text[],text[]), public.match_candidates(text[],text[],uuid,integer) to service_role;
notify pgrst, 'reload schema';
commit;
