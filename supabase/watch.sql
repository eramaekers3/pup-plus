-- pup+ on Apple Watch. Safe to run more than once; adds one table and one function, changes nothing else.
--
-- The iPhone app makes a random key for your watch and saves only its fingerprint (SHA-256) here.
-- The watch sends the key to pup+'s /api/watch, which calls pup_watch() with it. A key can read the
-- latest times and add the logs below for its own pup, and nothing else. Signing out in the iPhone
-- app deletes it.

create table if not exists public.pup_watch_keys (
  key_hash      text primary key,
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  household_id  uuid not null references public.pup_households on delete cascade,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);
create index if not exists pup_watch_keys_user on public.pup_watch_keys (user_id);
create index if not exists pup_watch_keys_household on public.pup_watch_keys (household_id);
alter table public.pup_watch_keys enable row level security;
drop policy if exists "Own watch keys" on public.pup_watch_keys;
create policy "Own watch keys" on public.pup_watch_keys for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.pup_is_member(household_id));

-- p_log: { id, what, at }, or null to just read.
--   what: pee | poop | both | meal | walk-start | walk-end | pee-in | poop-in | a behavior ('barking', …)
--         | sleep | wake | crate-in | crate-out
--         | edit (id = a log from the last day; sets its time, and `signaled` if sent)
--         | undo (id = the log to take back, up to 15 minutes later)
-- An ending (walk-end, wake, crate-out) has no record of its own. Its id is kept on the record it
-- ended, as `endId`, so it can be edited, undone, and counted once like the rest.
-- Sending the same log twice (a retry with no signal) only counts once.
create or replace function public.pup_watch(p_key text, p_log jsonb default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  k public.pup_watch_keys;
  h public.pup_households;
  who text;
  what text := p_log->>'what';
  rid uuid;
  t timestamptz;
  iso text;
  local_t text;
  d jsonb;
  kind text;
  knd text;
  since timestamptz;
  crated boolean;
  m record;
  w public.pup_records;
  n int := 0;
  title text;
  body text;
  tag text := 'activity';
  bad constant jsonb := '{"barking":"Barking","biting":"Biting / nipping","chewing":"Chewing","whining":"Whining","jumping":"Jumping up","pulling":"Leash pulling","other":"Other"}';
begin
  select * into k from public.pup_watch_keys where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex');
  if k.key_hash is null then return jsonb_build_object('error', 'key'); end if;
  select display_name into who from public.pup_members where household_id = k.household_id and user_id = k.user_id;
  if not found then return jsonb_build_object('error', 'key'); end if;
  who := coalesce(nullif(who, ''), 'Someone');
  select * into h from public.pup_households where id = k.household_id;
  update public.pup_watch_keys set last_used_at = now() where key_hash = k.key_hash;

  if p_log is not null then
    rid := (p_log->>'id')::uuid;
    t := least(coalesce((p_log->>'at')::timestamptz, now()), now());
    if t < now() - interval '2 days' then return jsonb_build_object('error', 'old'); end if;
    iso := to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
    local_t := to_char(t at time zone h.tz, 'FMHH12:MI');

    if what = 'undo' then
      update public.pup_records set deleted = true, updated_at = now()
        where id = rid and household_id = h.id and data->>'by' = k.user_id::text and not deleted
          and (data->>'created')::timestamptz > now() - interval '15 minutes';
      -- Taking back an ending: he's still asleep, in the crate or on the walk.
      update public.pup_records r set data = r.data - 'end' - 'out' - 'endId' - 'endedAt', updated_at = now()
        where r.household_id = h.id and r.kind in ('walk', 'sleep', 'crate') and r.data->>'endId' = rid::text and not r.deleted
          and (r.data->>'endedAt')::timestamptz > now() - interval '15 minutes';
    elsif what = 'edit' then
      update public.pup_records r set updated_at = now(),
          data = r.data || jsonb_build_object(case when r.kind in ('walk', 'sleep') then 'start' else 'at' end, iso)
            || case when r.kind = 'potty' and p_log ? 'signaled' and not coalesce((r.data->>'inside')::boolean, false)
                 then jsonb_build_object('signaled', coalesce((p_log->>'signaled')::boolean, false)) else '{}'::jsonb end
        where r.id = rid and r.household_id = h.id and r.data->>'by' = k.user_id::text and not r.deleted
          and r.kind in ('potty', 'meal', 'behavior', 'walk', 'sleep', 'crate') and (r.data->>'created')::timestamptz > now() - interval '1 day';
      update public.pup_records r set updated_at = now(),
          data = r.data || jsonb_build_object(case when r.kind = 'crate' then 'out' else 'end' end,
            to_char(greatest(t, (r.data->>(case when r.kind = 'crate' then 'at' else 'start' end))::timestamptz) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
        where r.household_id = h.id and r.kind in ('walk', 'sleep', 'crate') and r.data->>'endId' = rid::text and not r.deleted
          and (r.data->>'endedAt')::timestamptz > now() - interval '1 day';
    elsif what in ('walk-end', 'wake', 'crate-out') then
      knd := case what when 'walk-end' then 'walk' when 'wake' then 'sleep' else 'crate' end;
      -- A retry of an ending that already went through doesn't end the next one.
      if not exists (select 1 from public.pup_records r where r.household_id = h.id and r.kind = knd and r.data->>'endId' = rid::text) then
        select * into w from public.pup_records r where r.household_id = h.id and r.kind = knd and not r.deleted
          and case when r.kind = 'crate' then coalesce((r.data->>'timed')::boolean, false) and coalesce(r.data->>'out', '') = '' and (r.data->>'at')::timestamptz > now() - interval '24 hours'
                   else coalesce(r.data->>'end', '') = '' end
          order by coalesce(r.data->>'start', r.data->>'at') desc limit 1;
      end if;
      if w.id is not null then
        since := coalesce(w.data->>'start', w.data->>'at')::timestamptz;
        t := greatest(t, since);
        iso := to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
        d := jsonb_build_object('endId', rid, 'endedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
        update public.pup_records set data = data || d || jsonb_build_object(case when what = 'crate-out' then 'out' else 'end' end, iso), updated_at = now() where id = w.id;
        n := 1;
        body := round(extract(epoch from t - since) / 60) || ' min';
        if what = 'walk-end' then
          tag := 'walk'; title := h.name || ' is back from a walk'; body := body || ' with ' || who;
        elsif what = 'wake' then
          tag := 'sleep'; title := h.name || ' woke up'; body := 'Slept ' || body;
        else
          tag := 'crate'; title := h.name || ' is out of the crate'; body := body || ' · ' || who;
          -- Out of the crate also ends a nap in it, like on the phone.
          update public.pup_records r set data = r.data || d || jsonb_build_object('end', iso), updated_at = now()
            where r.household_id = h.id and r.kind = 'sleep' and not r.deleted and coalesce(r.data->>'end', '') = '' and r.data->>'where' = 'crate';
        end if;
      end if;
    else
      if what in ('pee', 'poop', 'both', 'pee-in', 'poop-in') then
        kind := 'potty';
        d := jsonb_build_object('at', iso, 'pee', what like 'pee%' or what = 'both', 'poop', what like 'poop%' or what = 'both', 'signaled', false);
        if what like '%-in' then
          d := (d - 'signaled') || '{"inside":true}';
          title := who || ' logged an accident'; body := initcap(split_part(what, '-', 1)) || ' inside · ' || local_t;
        else
          title := who || ' took ' || h.name || ' out'; body := case what when 'both' then 'Pee + poop' else initcap(what) end || ' · ' || local_t;
        end if;
      elsif what = 'meal' then
        kind := 'meal';
        -- The first meal on the plan nobody has logged today, like the phone does.
        select p.id, p.data->>'label' as label, coalesce(p.data->>'amount', '') as amount into m
          from public.pup_records p
          where p.household_id = h.id and p.kind = 'mealplan' and not p.deleted and coalesce(p.data->>'active', 'true') <> 'false'
            and not exists (select 1 from public.pup_records f where f.household_id = h.id and f.kind = 'meal' and not f.deleted
              and f.data->>'mealId' = p.id::text and ((f.data->>'at')::timestamptz at time zone h.tz)::date = (t at time zone h.tz)::date)
          order by lpad(p.data->>'time', 5, '0') limit 1;
        d := jsonb_build_object('at', iso, 'amount', coalesce(m.amount, ''));
        if m.id is not null then d := d || jsonb_build_object('mealId', m.id); end if;
        title := who || ' fed ' || h.name;
        body := coalesce(m.label, 'Meal') || case when coalesce(m.amount, '') <> '' then ' · ' || m.amount else '' end;
      elsif what = 'walk-start' then
        if exists (select 1 from public.pup_records r where r.household_id = h.id and r.kind = 'walk' and not r.deleted and coalesce(r.data->>'end', '') = '') then
          kind := null; -- already on one
        else
          kind := 'walk'; tag := 'walk';
          d := jsonb_build_object('start', iso);
          title := who || ' took ' || h.name || ' for a walk'; body := 'Started ' || local_t;
        end if;
      elsif what in ('sleep', 'crate-in') then
        crated := exists (select 1 from public.pup_records r where r.household_id = h.id and r.kind = 'crate' and not r.deleted
          and coalesce((r.data->>'timed')::boolean, false) and coalesce(r.data->>'out', '') = '' and (r.data->>'at')::timestamptz > now() - interval '24 hours');
        if what = 'crate-in' and not crated then
          kind := 'crate'; tag := 'crate';
          -- How he went in can be filled in on the phone.
          d := jsonb_build_object('at', iso, 'ease', 'easy', 'whine', 0, 'timed', true, 'away', false);
          title := who || ' put ' || h.name || ' in the crate'; body := 'Since ' || local_t;
        elsif what = 'sleep' and not exists (select 1 from public.pup_records r where r.household_id = h.id and r.kind = 'sleep' and not r.deleted and coalesce(r.data->>'end', '') = '') then
          kind := 'sleep'; tag := 'sleep';
          d := jsonb_build_object('start', iso, 'where', case when crated then 'crate' else 'other' end);
          title := h.name || ' is asleep'; body := case when crated then 'In the crate · ' else 'Napping · ' end || local_t;
        end if;
      elsif bad ? what then
        kind := 'behavior';
        d := jsonb_build_object('at', iso, 'level', 2, 'type', what);
        title := who || ' logged ' || lower(bad->>what); body := h.name;
      else
        return jsonb_build_object('error', 'what');
      end if;
      if kind is not null then
        insert into public.pup_records (id, household_id, user_id, kind, data, updated_at)
          values (rid, h.id, k.user_id, kind, d || jsonb_build_object('id', rid, 'by', k.user_id, 'created', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')), now())
          on conflict (id) do nothing;
        get diagnostics n = row_count;
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'pup', h.name,
    'pee', (select max((r.data->>'at')::timestamptz) from public.pup_records r where r.household_id = h.id and r.kind = 'potty' and not r.deleted and (r.data->>'pee')::boolean),
    'poop', (select max((r.data->>'at')::timestamptz) from public.pup_records r where r.household_id = h.id and r.kind = 'potty' and not r.deleted and (r.data->>'poop')::boolean),
    'meal', (select max((r.data->>'at')::timestamptz) from public.pup_records r where r.household_id = h.id and r.kind = 'meal' and not r.deleted),
    'walk', (select max((r.data->>'start')::timestamptz) from public.pup_records r where r.household_id = h.id and r.kind = 'walk' and not r.deleted and coalesce(r.data->>'end', '') = ''),
    -- Since when, if he's asleep or in the crate right now; and when he last woke up.
    'sleep', (select max((r.data->>'start')::timestamptz) from public.pup_records r where r.household_id = h.id and r.kind = 'sleep' and not r.deleted and coalesce(r.data->>'end', '') = ''),
    'crate', (select max((r.data->>'at')::timestamptz) from public.pup_records r where r.household_id = h.id and r.kind = 'crate' and not r.deleted
      and coalesce((r.data->>'timed')::boolean, false) and coalesce(r.data->>'out', '') = '' and (r.data->>'at')::timestamptz > now() - interval '24 hours'),
    'woke', (select max((r.data->>'end')::timestamptz) from public.pup_records r where r.household_id = h.id and r.kind = 'sleep' and not r.deleted and coalesce(r.data->>'end', '') <> ''),
    -- When he'll likely need to go out next (potty_reminders.sql).
    'due', (public.pup_potty_plan(h.id))->>'due',
    -- For /api/watch only: who to tell, when something new was logged.
    'ping', case when n > 0 and title is not null then jsonb_build_object('title', title, 'body', body, 'tag', tag,
      'subs', coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
        from public.push_subscriptions s join public.pup_members mm on mm.user_id = s.user_id
        where mm.household_id = h.id and s.app = 'pup' and s.user_id <> k.user_id), '[]'::jsonb)) end);
end $$;

revoke execute on function public.pup_watch(text, jsonb) from public;
grant execute on function public.pup_watch(text, jsonb) to anon, authenticated;
