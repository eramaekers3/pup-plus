/* ---------- Potty reminders ----------
   When is Remi likely to need to go out to pee? (Poop-only trips don't count.) Learned from the last two weeks of logs:
     · the usual gap between trips around this time of day (±90 min), ignoring gaps a nap reset
     · how long after eating he usually goes (a meal since his last trip)
     · going right after waking (a nap that ended since his last trip)
   The earliest of those wins. pup_tick sends one reminder when it's time and one follow-up 25 min
   later if nobody has logged a trip. Nothing while he's asleep, while he's crated with nobody
   home, or in quiet hours (except right after he wakes up, since someone's up then).
   Settings live on the pup's profile record: pottyReminders { on, quietFrom, quietTo }.
   src/potty.js mirrors this so the Today page's "next around" matches the notifications. */

create or replace function public.pup_potty_plan(p_hid uuid, p_at timestamptz default now())
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_tz text;
  v_last timestamptz;
  v_gap numeric; v_n int; v_src text := 'time';
  v_now_min int;
  v_meal timestamptz; v_meal_d numeric; v_mn int;
  v_wake timestamptz; v_wake_d numeric; v_wn int;
  v_asleep boolean; v_away boolean;
  v_due timestamptz; v_reason text;
begin
  select h.tz into v_tz from public.pup_households h where h.id = p_hid;
  if v_tz is null then return null; end if;

  select max((data->>'at')::timestamptz) into v_last from public.pup_records
  where household_id = p_hid and kind = 'potty' and not deleted and coalesce((data->>'pee')::boolean, true) and (data->>'at')::timestamptz <= p_at;
  if v_last is null then return null; end if;

  select exists (select 1 from public.pup_records where household_id = p_hid and kind = 'sleep' and not deleted
                 and coalesce(data->>'end', '') = '' and (data->>'start')::timestamptz between p_at - interval '16 hours' and p_at)
    into v_asleep;
  select exists (select 1 from public.pup_records where household_id = p_hid and kind = 'crate' and not deleted
                 and coalesce((data->>'timed')::boolean, false) and coalesce(data->>'out', '') = ''
                 and coalesce((data->>'away')::boolean, false) and (data->>'at')::timestamptz between p_at - interval '24 hours' and p_at)
    into v_away;

  v_now_min := extract(hour from p_at at time zone v_tz) * 60 + extract(minute from p_at at time zone v_tz);

  -- The usual gap, around this time of day.
  with trips as (
    select (data->>'at')::timestamptz t from public.pup_records
    where household_id = p_hid and kind = 'potty' and not deleted and coalesce((data->>'pee')::boolean, true)
      and (data->>'at')::timestamptz between p_at - interval '14 days' and p_at
  ), wakes as (
    select (data->>'end')::timestamptz w from public.pup_records
    where household_id = p_hid and kind = 'sleep' and not deleted and coalesce(data->>'end', '') <> ''
      and (data->>'end')::timestamptz > p_at - interval '15 days'
  ), g as (
    select t, lead(t) over (order by t) nt from trips
  ), ok as (
    select t, extract(epoch from nt - t) / 60 m,
           abs((extract(hour from t at time zone v_tz) * 60 + extract(minute from t at time zone v_tz)) - v_now_min) d
    from g
    where nt is not null and nt - t between interval '15 minutes' and interval '6 hours'
      and not exists (select 1 from wakes where w > t and w < nt)
  )
  select percentile_cont(0.5) within group (order by m), count(*) into v_gap, v_n from ok where least(d, 1440 - d) <= 90;
  if v_n < 6 then
    v_src := 'all';
    with trips as (
      select (data->>'at')::timestamptz t from public.pup_records
      where household_id = p_hid and kind = 'potty' and not deleted and coalesce((data->>'pee')::boolean, true)
        and (data->>'at')::timestamptz between p_at - interval '14 days' and p_at
    ), g as (select t, lead(t) over (order by t) nt from trips)
    select percentile_cont(0.5) within group (order by extract(epoch from nt - t) / 60), count(*) into v_gap, v_n
    from g where nt is not null and nt - t between interval '15 minutes' and interval '6 hours';
    if v_n < 4 then v_gap := 90; v_src := 'default'; end if;
  end if;
  v_gap := greatest(30, least(240, v_gap));

  -- How long after eating, and after waking, he usually goes.
  with meals as (
    select (data->>'at')::timestamptz t from public.pup_records
    where household_id = p_hid and kind = 'meal' and not deleted and (data->>'at')::timestamptz between p_at - interval '14 days' and p_at
  ), d as (
    select (select min(extract(epoch from (p.data->>'at')::timestamptz - meals.t) / 60) from public.pup_records p
            where p.household_id = p_hid and p.kind = 'potty' and not p.deleted and coalesce((p.data->>'pee')::boolean, true)
              and (p.data->>'at')::timestamptz > meals.t and (p.data->>'at')::timestamptz < meals.t + interval '2 hours') m
    from meals
  )
  select percentile_cont(0.5) within group (order by m), count(m) into v_meal_d, v_mn from d;
  v_meal_d := case when v_mn >= 4 then greatest(10, least(60, v_meal_d)) else 30 end;

  with wakes as (
    select (data->>'end')::timestamptz t from public.pup_records
    where household_id = p_hid and kind = 'sleep' and not deleted and coalesce(data->>'end', '') <> ''
      and (data->>'end')::timestamptz between p_at - interval '14 days' and p_at
  ), d as (
    select (select min(extract(epoch from (p.data->>'at')::timestamptz - wakes.t) / 60) from public.pup_records p
            where p.household_id = p_hid and p.kind = 'potty' and not p.deleted and coalesce((p.data->>'pee')::boolean, true)
              and (p.data->>'at')::timestamptz >= wakes.t and (p.data->>'at')::timestamptz < wakes.t + interval '1 hour') m
    from wakes
  )
  select percentile_cont(0.5) within group (order by m), count(m) into v_wake_d, v_wn from d;
  -- a few minutes of slack past his usual, so it doesn't buzz while you're already walking out
  v_wake_d := case when v_wn >= 4 then greatest(8, least(20, v_wake_d + 5)) else 10 end;

  select max((data->>'at')::timestamptz) into v_meal from public.pup_records
  where household_id = p_hid and kind = 'meal' and not deleted and (data->>'at')::timestamptz > v_last and (data->>'at')::timestamptz <= p_at;
  select max((data->>'end')::timestamptz) into v_wake from public.pup_records
  where household_id = p_hid and kind = 'sleep' and not deleted and coalesce(data->>'end', '') <> ''
    and (data->>'end')::timestamptz > v_last + interval '15 minutes' and (data->>'end')::timestamptz <= p_at; -- woke right after a trip: already handled

  v_due := v_last + make_interval(mins => round(v_gap)::int); v_reason := 'gap';
  if v_meal is not null and v_meal + make_interval(mins => round(v_meal_d)::int) < v_due then
    v_due := v_meal + make_interval(mins => round(v_meal_d)::int); v_reason := 'meal';
  end if;
  if v_wake is not null and v_wake + make_interval(mins => round(v_wake_d)::int) < v_due then
    v_due := v_wake + make_interval(mins => round(v_wake_d)::int); v_reason := 'wake';
  end if;

  return jsonb_build_object('due', v_due, 'reason', v_reason, 'last', v_last, 'gap', round(v_gap), 'gapFrom', v_src,
    'mealAt', v_meal, 'mealDelay', round(v_meal_d), 'wakeAt', v_wake, 'wakeDelay', round(v_wake_d),
    'asleep', v_asleep, 'away', v_away);
end $$;
revoke execute on function public.pup_potty_plan(uuid, timestamptz) from public, anon, authenticated;

create or replace function public.pup_dur(m numeric) returns text language sql immutable as $$
  select case when round(m) >= 60 then (round(m)::int / 60) || 'h' || case when round(m)::int % 60 > 0 then ' ' || (round(m)::int % 60) || 'm' else '' end
              else round(m)::int || ' min' end;
$$;

-- The reminders to send right now, as notes for /api/tick.
create or replace function public.pup_potty_notes(p_at timestamptz default now())
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r record;
  pl jsonb;
  set_ jsonb;
  notes jsonb := '[]'::jsonb;
  v_due timestamptz; v_last timestamptz; v_reason text;
  v_local time; v_qf time; v_qt time; v_quiet boolean;
  v_key text; v_title text; v_body text; v_since numeric;
  v_subs jsonb;
begin
  for r in
    select h.id hid, h.name pup, h.tz, coalesce(p.data, '{}'::jsonb) prof
    from public.pup_households h
    left join public.pup_records p on p.id = h.id and not p.deleted
  loop
    set_ := coalesce(r.prof->'pottyReminders', '{}'::jsonb);
    if not coalesce((set_->>'on')::boolean, true) then continue; end if;

    pl := public.pup_potty_plan(r.hid, p_at);
    if pl is null or (pl->>'asleep')::boolean or (pl->>'away')::boolean then continue; end if;
    v_due := (pl->>'due')::timestamptz; v_last := (pl->>'last')::timestamptz; v_reason := pl->>'reason';
    if p_at < v_due or p_at > v_due + interval '3 hours' then continue; end if;
    if v_last < p_at - interval '10 hours' then continue; end if; -- not being logged today

    v_local := (p_at at time zone r.tz)::time;
    v_qf := coalesce(nullif(set_->>'quietFrom', ''), '23:00')::time;
    v_qt := coalesce(nullif(set_->>'quietTo', ''), '06:00')::time;
    v_quiet := case when v_qf = v_qt then false
                    when v_qf < v_qt then v_local >= v_qf and v_local < v_qt
                    else v_local >= v_qf or v_local < v_qt end;
    if v_quiet and v_reason <> 'wake' then continue; end if;

    v_since := extract(epoch from p_at - v_last) / 60;
    if p_at >= v_due + interval '25 minutes' then
      -- Follow-up, once, if the first one went out and still nothing's logged.
      if not exists (select 1 from public.pup_push_log where household_id = r.hid and key like 'potty:' || extract(epoch from v_last)::bigint || ':%' and key not like '%:again') then continue; end if;
      v_key := 'potty:' || extract(epoch from v_last)::bigint || ':again';
      v_title := 'Still need to take ' || r.pup || ' out?';
      v_body := 'No potty logged · ' || public.pup_dur(v_since) || ' since he last went';
    else
      v_key := 'potty:' || extract(epoch from v_last)::bigint || ':' || v_reason;
      -- Never two within 15 minutes (say a meal right after the first reminder).
      if exists (select 1 from public.pup_push_log where household_id = r.hid and key like 'potty:%' and sent_at > p_at - interval '15 minutes') then continue; end if;
      v_title := 'Time to take ' || r.pup || ' out';
      v_body := case v_reason
        when 'meal' then 'He ate ' || public.pup_dur(extract(epoch from p_at - (pl->>'mealAt')::timestamptz) / 60) || ' ago · he usually goes about ' || public.pup_dur((pl->>'mealDelay')::numeric) || ' after eating'
        when 'wake' then 'He woke up ' || public.pup_dur(extract(epoch from p_at - (pl->>'wakeAt')::timestamptz) / 60) || ' ago'
        else 'It''s been ' || public.pup_dur(v_since) || ' · he usually goes every ' || public.pup_dur((pl->>'gap')::numeric)
             || case when pl->>'gapFrom' = 'time' then ' around now' else '' end
      end;
    end if;

    select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb) into v_subs
    from public.push_subscriptions s join public.pup_members mm on mm.user_id = s.user_id
    where mm.household_id = r.hid and s.app = 'pup';
    if jsonb_array_length(v_subs) = 0 then continue; end if;

    begin
      insert into public.pup_push_log (household_id, key) values (r.hid, v_key);
    exception when unique_violation then continue;
    end;
    notes := notes || jsonb_build_object('title', v_title, 'body', v_body, 'tag', 'potty', 'url', '/#home', 'subs', v_subs);
  end loop;
  return notes;
end $$;
revoke execute on function public.pup_potty_notes(timestamptz) from public, anon, authenticated;
