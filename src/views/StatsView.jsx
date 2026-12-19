import { useState } from 'react';
import { Seg, Empty, Fold } from '../components/ui.jsx';
import { Bars, HBars, WeightChart } from '../components/charts.jsx';
import { useKind, useVersion } from '../store.js';
import { getSession, nameOf } from '../session.js';
import { typicalGap, mealPlan, sleepMinutes, crateMinutes } from '../model.js';
import { dayKey, addDays, fromKey, dur, hhmmLabel } from '../lib/dates.js';

const RANGES = [
  { id: 7, name: '7 days' },
  { id: 14, name: '14 days' },
  { id: 30, name: '30 days' },
];
const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function StatsView() {
  useVersion();
  const potty = useKind('potty');
  const meals = useKind('meal');
  const walks = useKind('walk');
  const sleeps = useKind('sleep');
  const crates = useKind('crate');
  const weights = useKind('weight');
  const care = useKind('carelog');
  const notes = useKind('behavior');
  const [range, setRange] = useState(14);
  const today = dayKey();
  const days = Array.from({ length: range }, (_, i) => addDays(today, i - range + 1));
  const inRange = (iso) => iso && dayKey(iso) >= days[0];
  const dayLbl = (k, i) => (range <= 14 ? DOW[fromKey(k).getDay()] : i % 5 === 0 ? String(fromKey(k).getDate()) : '');

  const P = potty.filter((p) => inRange(p.at));
  if (!P.length && !walks.length && !meals.length && !sleeps.length && !crates.length) {
    return (
      <div className="view">
        <header className="view-head"><h1>Patterns</h1></header>
        <Empty icon="stats" title="Patterns show up after a few days">Keep logging potty trips, meals and walks.</Empty>
      </div>
    );
  }

  // Potty by hour of day: when he usually needs to go.
  const hours = Array.from({ length: 24 }, (_, h) => ({ label: h % 6 === 0 ? `${h % 12 || 12}${h < 12 ? 'a' : 'p'}` : '', value: P.filter((p) => new Date(p.at).getHours() === h).length }));
  const peak = hours.reduce((b, h, i) => (h.value > hours[b].value ? i : b), 0);
  const gap = typicalGap(range);

  // Signaling: share of trips where he asked to go out.
  const sigByDay = days.map((k, i) => {
    const t = P.filter((p) => dayKey(p.at) === k);
    return { label: dayLbl(k, i), value: t.length ? Math.round((t.filter((p) => p.signaled).length / t.length) * 100) : 0 };
  });
  const sigAll = P.length ? Math.round((P.filter((p) => p.signaled).length / P.length) * 100) : 0;
  const half = Math.floor(days.length / 2);
  const sigRate = (list) => (list.length ? Math.round((list.filter((p) => p.signaled).length / list.length) * 100) : null);
  const sigEarly = sigRate(P.filter((p) => dayKey(p.at) < days[half]));
  const sigLate = sigRate(P.filter((p) => dayKey(p.at) >= days[half]));

  const accByDay = days.map((k, i) => ({ label: dayLbl(k, i), value: P.filter((p) => p.inside && dayKey(p.at) === k).length }));
  const accTotal = P.filter((p) => p.inside).length;
  const tripsByDay = days.map((k, i) => ({ label: dayLbl(k, i), value: P.filter((p) => dayKey(p.at) === k).length }));

  // Walks: minutes per day.
  const W = walks.filter((w) => w.end && inRange(w.start));
  const walkByDay = days.map((k, i) => ({
    label: dayLbl(k, i),
    value: Math.round(W.filter((w) => dayKey(w.start) === k).reduce((a, w) => a + (new Date(w.end) - new Date(w.start)) / 60000, 0)),
  }));
  const walkTotal = walkByDay.reduce((a, d) => a + d.value, 0);

  // Sleep: hours per calendar day (a night is split at midnight), naps, night wake-ups.
  const dayStart = (k) => fromKey(k).setHours(0, 0, 0, 0);
  const S = sleeps.filter((x) => x.start && (x.end || x.start) >= `${days[0]}`);
  const sleepByDay = days.map((k, i) => ({ label: dayLbl(k, i), value: +(S.reduce((a, x) => a + sleepMinutes(x, dayStart(k), dayStart(k) + 86400000), 0) / 60).toFixed(1) }));
  const sleepDays = sleepByDay.filter((d) => d.value > 0);
  const avgSleep = sleepDays.length ? sleepDays.reduce((a, d) => a + d.value, 0) / sleepDays.length : 0;
  const hourOf = (iso) => new Date(iso).getHours() + new Date(iso).getMinutes() / 60;
  const naps = S.filter((x) => { const h = hourOf(x.start); return h >= 7 && h < 19; });
  const nightWakes = S.filter((x) => x.end && (hourOf(x.end) >= 22 || hourOf(x.end) < 5));
  const avgClock = (hrs) => {
    if (!hrs.length) return '—';
    const m = Math.round((hrs.reduce((a, h) => a + h, 0) / hrs.length) * 60) % 1440;
    return `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')}${m < 720 ? 'a' : 'p'}`;
  };
  const upTimes = days.map((k) => S.filter((x) => x.end && dayKey(x.end) === k && hourOf(x.end) >= 4 && hourOf(x.end) < 11).map((x) => hourOf(x.end)).sort((a, b) => b - a)[0]).filter((h) => h != null);
  const bedTimes = days.map((k) => S.filter((x) => dayKey(x.start) === k && hourOf(x.start) >= 18).map((x) => hourOf(x.start)).sort((a, b) => b - a)[0]).filter((h) => h != null);
  const sleepDaysCount = Math.max(1, sleepDays.length);

  // Crate: how often, how easily he goes in, how much he whines.
  const C = crates.filter((c) => inRange(c.at));
  const crateByDay = days.map((k, i) => ({ label: dayLbl(k, i), value: C.filter((c) => dayKey(c.at) === k).length }));
  const whineByDay = days.map((k, i) => {
    const t = C.filter((c) => dayKey(c.at) === k);
    return { label: dayLbl(k, i), value: t.length ? +(t.reduce((a, c) => a + (c.whine || 0), 0) / t.length).toFixed(1) : 0 };
  });
  const pct = (list, f) => (list.length ? Math.round((list.filter(f).length / list.length) * 100) : null);
  const easyEarly = pct(C.filter((c) => dayKey(c.at) < days[half]), (c) => c.ease === 'easy');
  const easyLate = pct(C.filter((c) => dayKey(c.at) >= days[half]), (c) => c.ease === 'easy');
  // Timed stays: how long, and how long he manages with nobody home.
  const timed = C.filter((c) => c.timed && c.out);
  const avgMin = (l) => (l.length ? l.reduce((a, c) => a + crateMinutes(c), 0) / l.length : null);
  const homeAvg = avgMin(timed.filter((c) => !c.away));
  const awayAvg = avgMin(timed.filter((c) => c.away));
  const longestAway = timed.filter((c) => c.away).reduce((m, c) => Math.max(m, crateMinutes(c)), 0);
  const crateMinByDay = days.map((k, i) => ({ label: dayLbl(k, i), value: Math.round(timed.filter((c) => dayKey(c.at) === k).reduce((a, c) => a + crateMinutes(c), 0)) }));

  // Meals on schedule.
  const plan = mealPlan();
  const M = meals.filter((m) => inRange(m.at));
  const planned = plan.length * days.length;
  const onTime = M.filter((m) => {
    const p = m.mealId && plan.find((x) => x.id === m.mealId);
    if (!p) return false;
    const d = new Date(m.at);
    const [h, mm] = p.time.split(':').map(Number);
    return Math.abs(d.getHours() * 60 + d.getMinutes() - (h * 60 + mm)) <= 45;
  }).length;
  const avgTime = plan.map((p) => {
    const ts = M.filter((m) => m.mealId === p.id).map((m) => new Date(m.at).getHours() * 60 + new Date(m.at).getMinutes());
    if (!ts.length) return null;
    const a = Math.round(ts.reduce((x, y) => x + y, 0) / ts.length);
    return { label: p.label, planned: hhmmLabel(p.time), actual: hhmmLabel(`${Math.floor(a / 60)}:${a % 60}`) };
  }).filter(Boolean);

  // Who did what.
  const people = getSession().members;
  const tally = (list, uid) => list.filter((r) => r.by === uid).length;
  const who = people.map((m) => ({
    name: nameOf(m.user_id),
    potty: tally(P, m.user_id),
    meals: tally(M, m.user_id),
    walks: tally(W, m.user_id),
    care: tally(care.filter((c) => inRange(c.at)), m.user_id),
  }));

  const N = notes.filter((n) => inRange(n.at) && n.type !== 'good');
  const notesByDay = days.map((k, i) => ({ label: dayLbl(k, i), value: N.filter((n) => dayKey(n.at) === k).length }));

  return (
    <div className="view stats-view">
      <header className="view-head">
        <h1>Patterns</h1>
      </header>
      <Seg value={range} options={RANGES} onChange={setRange} small />

      <Fold id="p-when" card title="When he needs to go" brief summary={gap ? `every ${dur(gap)}` : null}>
        <Bars tone="potty" values={hours} highlight={peak} />
        <div className="facts">
          <div><b>{(P.length / range).toFixed(1)}</b><small>trips a day</small></div>
          <div><b>{gap ? dur(gap) : '—'}</b><small>usual gap</small></div>
          <div><b>{hours[peak].value ? `${peak % 12 || 12}${peak < 12 ? 'a' : 'p'}` : '—'}</b><small>busiest hour</small></div>
        </div>
      </Fold>

      <Fold id="p-trips" card mini title="Potty trips" pill={<span className="pill skin-only">{(P.length / range).toFixed(1)} a day</span>}>
        <Bars tone="potty" values={tripsByDay} labelEvery={1} />
      </Fold>

      {accTotal > 0 && (
        <Fold id="p-accidents" card mini title="Accidents inside" pill={<span className="pill">{accTotal}</span>}>
          <Bars tone="acc" values={accByDay} />
          <p className="muted small">{Math.round((accTotal / P.length) * 100)}% of potty trips were inside.</p>
        </Fold>
      )}

      <Fold id="p-signal" card mini title="Signaling" pill={<span className="pill">{sigAll}%</span>}>
        <Bars tone="signal" values={sigByDay} unit="%" />
        <p className="muted small">
          Share of trips where he asked to go out.
          {sigEarly != null && sigLate != null ? ` ${sigLate >= sigEarly ? 'Up' : 'Down'} from ${sigEarly}% to ${sigLate}% over this range.` : ''}
        </p>
      </Fold>

      <Fold id="p-walks" card mini title="Walks" pill={<span className="pill">{dur(walkTotal)}</span>}>
        <Bars tone="walks" values={walkByDay} />
        <p className="muted small">{W.length} walks · {W.length ? dur(walkTotal / W.length) : '0 min'} average</p>
      </Fold>

      {C.length > 0 && (
        <Fold id="p-crate" card title="Crate" pill={<span className="pill">{(C.length / range).toFixed(1)} a day</span>}>
          <Bars tone="crates" values={crateByDay} />
          <div className="facts">
            <div><b>{pct(C, (c) => c.ease === 'easy')}%</b><small>went right in</small></div>
            <div><b>{pct(C, (c) => !c.whine)}%</b><small>no whining</small></div>
            <div><b>{pct(C, (c) => c.ease === 'fought')}%</b><small>fought it</small></div>
          </div>
          <h3 className="sub-head" style={{ marginTop: 14 }}>Average whining (0 none, 3 a lot)</h3>
          <Bars values={whineByDay} height={80} tone="whine" />
          {easyEarly != null && easyLate != null && <p className="muted small">Going in easily: {easyEarly}% → {easyLate}% over this range.</p>}
          {timed.length > 0 && (
            <>
              <h3 className="sub-head" style={{ marginTop: 14 }}>Minutes in the crate</h3>
              <Bars values={crateMinByDay} height={80} tone="crates" />
              <div className="facts">
                <div><b>{homeAvg != null ? dur(homeAvg) : '—'}</b><small>average, you home</small></div>
                <div><b>{awayAvg != null ? dur(awayAvg) : '—'}</b><small>average, you left</small></div>
                <div><b>{longestAway ? dur(longestAway) : '—'}</b><small>longest alone</small></div>
              </div>
              <p className="muted small">{timed.filter((c) => c.away).length} of {timed.length} timed stays with nobody home.</p>
            </>
          )}
        </Fold>
      )}

      {S.length > 0 && (
        <Fold id="p-sleep" card title="Sleep" pill={<span className="pill">{avgSleep.toFixed(1)}h a day</span>}>
          <Bars values={sleepByDay} unit="h" tone="sleep" />
          <div className="facts">
            <div><b>{avgClock(upTimes)}</b><small>up for the day</small></div>
            <div><b>{avgClock(bedTimes)}</b><small>bedtime</small></div>
            <div><b>{(nightWakes.length / sleepDaysCount).toFixed(1)}</b><small>night wake-ups</small></div>
          </div>
          <p className="muted small">{(naps.length / sleepDaysCount).toFixed(1)} naps a day · {naps.length ? dur(naps.reduce((a, x) => a + sleepMinutes(x, 0, Infinity), 0) / naps.length) : '0 min'} typical nap</p>
        </Fold>
      )}

      {plan.length > 0 && (
        <Fold id="p-meals" card title="Meals" pill={<span className="pill">{planned ? Math.round((onTime / planned) * 100) : 0}% on time</span>}>
          {avgTime.length > 0 ? (
            <div className="meal-times">
              {avgTime.map((a) => (
                <div key={a.label}>
                  <b>{a.label}</b>
                  <span className="muted">planned {a.planned}</span>
                  <span>avg {a.actual}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted small">Log meals to see how close you are to the schedule.</p>
          )}
        </Fold>
      )}

      {weights.length > 1 && (
        <Fold id="p-growth" card title="Growth" brief summary={`${[...weights].sort((a, b) => b.date.localeCompare(a.date))[0].lbs} lb`}>
          <WeightChart weights={weights} />
        </Fold>
      )}

      {N.length > 0 && (
        <Fold id="p-rough" card mini title="Rough moments" pill={<span className="pill skin-only">{N.length}</span>}>
          <Bars tone="acc" values={notesByDay} />
        </Fold>
      )}

      {who.length > 1 && (
        <Fold id="p-who" card title="Who did what">
          <table className="who-table">
            <thead>
              <tr><th></th><th>Potty</th><th>Meals</th><th>Walks</th><th>Care</th></tr>
            </thead>
            <tbody>
              {who.map((w) => (
                <tr key={w.name}><th>{w.name}</th><td>{w.potty}</td><td>{w.meals}</td><td>{w.walks}</td><td>{w.care}</td></tr>
              ))}
            </tbody>
          </table>
        </Fold>
      )}
      {who.length === 1 && (
        <Fold id="p-who" card title="Logged by you">
          <HBars values={[{ label: 'Potty', value: who[0].potty }, { label: 'Meals', value: who[0].meals }, { label: 'Walks', value: who[0].walks }]} />
        </Fold>
      )}
    </div>
  );
}
