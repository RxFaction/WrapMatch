-- Return only a contact-availability signal for ranking; never contact details.
-- The Edge Function still rechecks selected profiles before returning contacts.
begin;

drop function public.match_candidates(text[],text[],uuid,integer);

create function public.match_candidates(keys text[], songs text[], own_id uuid, cap integer)
returns table(id uuid,display_name text,adult_confirmed boolean,participating boolean,top_artists text[],song_titles text[],song_artists text[],genres text[],listening_minutes integer,country text,region text,city text,display_location boolean,contact_available boolean)
language sql stable security definer set search_path=public as $$
  select p.id,p.display_name,p.adult_confirmed,p.participating,p.top_artists,p.song_titles,p.song_artists,p.genres,p.listening_minutes,p.country,p.region,p.city,p.display_location,
    ((p.share_contact and p.instagram_handle<>'') or (p.share_email and p.email_address<>''))
  from profiles p
  where p.participating and p.id<>own_id and (p.artist_keys && keys or p.song_keys && songs)
  order by p.created_at,p.id limit greatest(0,least(coalesce(cap,5000),5000))
$$;
revoke all on function public.match_candidates(text[],text[],uuid,integer) from public,anon,authenticated;
grant execute on function public.match_candidates(text[],text[],uuid,integer) to service_role;
notify pgrst, 'reload schema';
commit;
