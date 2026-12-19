-- pup+ database. Lives in the Lifestyle+ Supabase project next to lifestyle+, shoot+ and fit+.
-- Everything is prefixed pup_ so it never touches the other apps' tables.
--
-- A household is one pup shared by several people (you and your wife). Each of you signs in with
-- your own email; every log is visible to everyone in the household and records who made it.
-- Safe to run more than once.

create table if not exists public.pup_households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'Our pup',
  join_code   text not null unique,
  tz          text not null default 'America/Chicago',
  created_by  uuid not null default auth.uid() references auth.users on delete cascade,
  created_at  timestamptz not null default now()
);

create table if not exists public.pup_members (
  household_id  uuid not null references public.pup_households on delete cascade,
  user_id       uuid not null references auth.users on delete cascade,
  display_name  text not null default '',
  joined_at     timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index if not exists pup_members_user on public.pup_members (user_id);

-- Every log (potty, meal, walk, weigh-in, photo, care item, …) is one record.
create table if not exists public.pup_records (
  id            uuid primary key,
  household_id  uuid not null references public.pup_households on delete cascade,
  user_id       uuid default auth.uid() references auth.users on delete set null,
  kind          text not null,
  data          jsonb not null default '{}'::jsonb,
  updated_at    timestamptz not null,
  deleted       boolean not null default false,
  synced_at     timestamptz not null default now()
);
create index if not exists pup_records_hh_synced on public.pup_records (household_id, synced_at);
create index if not exists pup_records_hh_kind on public.pup_records (household_id, kind);

-- Is the signed-in user in this household? (security definer so policies don't loop on pup_members)
create or replace function public.pup_is_member(hid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pup_members where household_id = hid and user_id = auth.uid());
$$;

alter table public.pup_households enable row level security;
alter table public.pup_members enable row level security;
alter table public.pup_records enable row level security;

drop policy if exists "Members see household" on public.pup_households;
create policy "Members see household" on public.pup_households for select using (public.pup_is_member(id));
drop policy if exists "Members edit household" on public.pup_households;
create policy "Members edit household" on public.pup_households for update using (public.pup_is_member(id)) with check (public.pup_is_member(id));

drop policy if exists "Members see members" on public.pup_members;
create policy "Members see members" on public.pup_members for select using (public.pup_is_member(household_id));
drop policy if exists "Edit own membership" on public.pup_members;
create policy "Edit own membership" on public.pup_members for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Leave household" on public.pup_members;
create policy "Leave household" on public.pup_members for delete using (user_id = auth.uid());

drop policy if exists "Household records" on public.pup_records;
create policy "Household records" on public.pup_records for all
  using (public.pup_is_member(household_id))
  with check (public.pup_is_member(household_id));

create or replace function public.pup_touch_synced_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.synced_at = now();
  return new;
end $$;
drop trigger if exists pup_records_touch on public.pup_records;
create trigger pup_records_touch before insert or update on public.pup_records
  for each row execute function public.pup_touch_synced_at();

-- Start a household (the first person to set up pup+).
create or replace function public.pup_create_household(p_name text, p_display_name text, p_tz text default 'America/Chicago')
returns public.pup_households language plpgsql security definer set search_path = public as $$
declare h public.pup_households; code text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  loop
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
      into code from generate_series(1, 6);
    exit when not exists (select 1 from public.pup_households where join_code = code);
  end loop;
  insert into public.pup_households (name, join_code, tz, created_by)
    values (coalesce(nullif(trim(p_name), ''), 'Our pup'), code, coalesce(p_tz, 'America/Chicago'), auth.uid())
    returning * into h;
  insert into public.pup_members (household_id, user_id, display_name) values (h.id, auth.uid(), coalesce(p_display_name, ''));
  return h;
end $$;

-- Join with the 6-letter code from the other person's Settings.
create or replace function public.pup_join_household(p_code text, p_display_name text)
returns public.pup_households language plpgsql security definer set search_path = public as $$
declare h public.pup_households;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into h from public.pup_households where join_code = upper(trim(p_code));
  if h.id is null then raise exception 'That code doesn''t match a pup'; end if;
  insert into public.pup_members (household_id, user_id, display_name) values (h.id, auth.uid(), coalesce(p_display_name, ''))
    on conflict (household_id, user_id) do update set display_name = excluded.display_name;
  return h;
end $$;

-- Photos: private bucket, one folder per household.
insert into storage.buckets (id, name, public) values ('pup-photos', 'pup-photos', false) on conflict (id) do nothing;
drop policy if exists "pup photos read" on storage.objects;
create policy "pup photos read" on storage.objects for select to authenticated
  using (bucket_id = 'pup-photos' and public.pup_is_member(((storage.foldername(name))[1])::uuid));
drop policy if exists "pup photos write" on storage.objects;
create policy "pup photos write" on storage.objects for insert to authenticated
  with check (bucket_id = 'pup-photos' and public.pup_is_member(((storage.foldername(name))[1])::uuid));
drop policy if exists "pup photos delete" on storage.objects;
create policy "pup photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'pup-photos' and public.pup_is_member(((storage.foldername(name))[1])::uuid));

/* ---------- Notifications ----------
   Phones subscribe into the shared push_subscriptions table with app = 'pup'.
   pup+'s server never gets the database service key: it only calls these two functions. */

-- The other people in your household's phones, for "partner activity" pings.
create or replace function public.pup_partner_subs()
returns table (endpoint text, p256dh text, auth text) language sql stable security definer set search_path = public as $$
  select s.endpoint, s.p256dh, s.auth
  from public.push_subscriptions s
  join public.pup_members them on them.user_id = s.user_id
  join public.pup_members me on me.household_id = them.household_id and me.user_id = auth.uid()
  where s.app = 'pup' and s.user_id <> auth.uid();
$$;

-- A phone that dropped its subscription (410 Gone) is cleaned up here.
create or replace function public.pup_drop_sub(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_subscriptions s
  where s.endpoint = p_endpoint and s.app = 'pup'
    and exists (select 1 from public.pup_members them join public.pup_members me on me.household_id = them.household_id
                where them.user_id = s.user_id and me.user_id = auth.uid());
$$;

-- Meal and potty reminders, once each.
create table if not exists public.pup_push_log (
  household_id uuid not null references public.pup_households on delete cascade,
  key          text not null,
  sent_at      timestamptz not null default now(),
  primary key (household_id, key)
);
alter table public.pup_push_log enable row level security; -- no policies: server/cron only

-- Runs every minute (pg_cron). For each scheduled meal whose time just arrived that nobody has
-- logged today, sends one notification to every phone in the household via the app's /api/tick.
create or replace function public.pup_tick()
returns void language plpgsql security definer set search_path = public as $$
declare
  r record;
  notes jsonb := '[]'::jsonb;
  url text;
  secret text;
begin
  for r in
    select h.id as hid, h.name as pup, h.tz, m.id as meal_id, m.data as meal,
           (now() at time zone h.tz)::date as today,
           ((now() at time zone h.tz)::time) as nowt
    from public.pup_households h
    join public.pup_records m on m.household_id = h.id and m.kind = 'mealplan' and not m.deleted
    where coalesce((m.data->>'active')::boolean, true)
      and (m.data->>'time') ~ '^\d{1,2}:\d{2}$'
  loop
    -- due within the last 4 minutes (covers a skipped tick)
    if r.nowt >= (r.meal->>'time')::time and r.nowt < (r.meal->>'time')::time + interval '4 minutes' then
      -- already fed for this meal today (or within the hour before)?
      if exists (
        select 1 from public.pup_records f
        where f.household_id = r.hid and f.kind = 'meal' and not f.deleted
          and ((f.data->>'at')::timestamptz at time zone r.tz)::date = r.today
          and (f.data->>'mealId' = r.meal_id::text
               or (coalesce(f.data->>'mealId', '') = ''
                   and ((f.data->>'at')::timestamptz at time zone r.tz) >= (r.today + (r.meal->>'time')::time) - interval '60 minutes'))
      ) then continue; end if;
      begin
        insert into public.pup_push_log (household_id, key) values (r.hid, 'meal:' || r.today || ':' || r.meal_id);
      exception when unique_violation then continue;
      end;
      notes := notes || jsonb_build_object(
        'title', 'Feed ' || r.pup,
        'body', trim(both ' ·' from coalesce(r.meal->>'label', 'Meal') || ' · ' || coalesce(r.meal->>'amount', '')),
        'tag', 'meal',
        'url', '/#home',
        'subs', coalesce((
          select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
          from public.push_subscriptions s join public.pup_members mm on mm.user_id = s.user_id
          where mm.household_id = r.hid and s.app = 'pup'), '[]'::jsonb));
    end if;
  end loop;

  -- Potty reminders (see potty_reminders.sql, which must be run before this).
  begin
    notes := notes || public.pup_potty_notes();
  exception when others then raise warning 'pup potty reminders: %', sqlerrm;
  end;

  delete from public.pup_push_log where sent_at < now() - interval '3 days';
  if jsonb_array_length(notes) = 0 then return; end if;

  select decrypted_secret into url from vault.decrypted_secrets where name = 'pup_app_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'pup_cron_secret';
  if url is null or secret is null then return; end if;
  perform net.http_post(
    url := url || '/api/tick',
    headers := jsonb_build_object('Authorization', 'Bearer ' || secret, 'Content-Type', 'application/json'),
    body := jsonb_build_object('notes', notes),
    timeout_milliseconds := 20000);
end $$;

revoke execute on function public.pup_tick() from public, anon, authenticated;
revoke execute on function public.pup_drop_sub(text) from public, anon;
revoke execute on function public.pup_partner_subs() from public, anon;
revoke execute on function public.pup_create_household(text, text, text) from public, anon;
revoke execute on function public.pup_join_household(text, text) from public, anon;

-- One-time (already done): the app address and a secret that matches CRON_SECRET in Vercel.
--   select vault.create_secret('https://<app>.vercel.app', 'pup_app_url');
--   select vault.create_secret('<CRON_SECRET>', 'pup_cron_secret');
select cron.schedule('pup-push-tick', '* * * * *', $cron$ select public.pup_tick(); $cron$);

-- Live updates between your two phones.
do $$ begin
  alter publication supabase_realtime add table public.pup_records;
exception when duplicate_object then null; end $$;
