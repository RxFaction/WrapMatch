create table public.app_settings (id boolean primary key default true check(id), signups_paused boolean not null default true, max_profiles integer not null default 5000 check(max_profiles>0));
insert into public.app_settings(id) values(true);
create table public.profiles (id uuid primary key default gen_random_uuid(), token_hash text unique not null check(token_hash ~ '^[a-f0-9]{64}$'), profile jsonb not null, artist_keys text[] not null, song_keys text[] not null, active boolean not null default true, created_at timestamptz not null default now());
create index profile_artists on public.profiles using gin(artist_keys) where active;
create index profile_songs on public.profiles using gin(song_keys) where active;
create table public.rate_buckets (key text primary key, hits integer not null, expires_at timestamptz not null);
alter table public.profiles enable row level security;
alter table public.app_settings enable row level security;
alter table public.rate_buckets enable row level security;
revoke all on public.profiles, public.app_settings, public.rate_buckets from anon, authenticated;
-- Intentionally no anon/authenticated policies: only the server service role can access records.
create function public.consume_rate(bucket text, max_hits integer, seconds integer) returns boolean language plpgsql security definer set search_path=public as $$
declare n integer;
begin
 delete from rate_buckets where expires_at < now();
 insert into rate_buckets(key,hits,expires_at) values(bucket,1,now()+make_interval(secs=>seconds)) on conflict(key) do update set hits=case when rate_buckets.expires_at<now() then 1 else rate_buckets.hits+1 end, expires_at=case when rate_buckets.expires_at<now() then now()+make_interval(secs=>seconds) else rate_buckets.expires_at end returning hits into n;
 return n<=max_hits;
end $$;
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
revoke all on function public.consume_rate(text,integer,integer), public.create_profile(text,jsonb,text[],text[]), public.match_candidates(text[],text[],uuid,integer) from public, anon, authenticated;
grant execute on function public.consume_rate(text,integer,integer), public.create_profile(text,jsonb,text[],text[]), public.match_candidates(text[],text[],uuid,integer) to service_role;
create index rate_expiration on public.rate_buckets(expires_at);
grant all on public.profiles, public.app_settings, public.rate_buckets to service_role;
