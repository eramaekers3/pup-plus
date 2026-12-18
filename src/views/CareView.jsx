import { useState } from 'react';
import { Icon, Empty, Fold } from '../components/ui.jsx';
import { CareItemSheet, WeightSheet } from '../components/sheets.jsx';
import { useKind, useVersion } from '../store.js';
import { nameOf } from '../session.js';
import { careItems, careStatus, logCare, streak, profile } from '../model.js';
import { dayKey, shortDate, longDate } from '../lib/dates.js';
import { WeightChart, GrowthChart } from '../components/charts.jsx';
import { adultEstimate } from '../growth.js';
import VetRecords from '../components/VetRecords.jsx';

const ICON = { flea: 'pill', heartworm: 'pill', nails: 'scissors', bath: 'bath', brush: 'brush', groomer: 'sparkle', custom: 'care' };

/** How far through its cycle an item is, 0 to 1. Mist and Glow draw it. */
const cycle = (it, st) => (st.daysLeft == null ? 0 : Math.max(0.03, Math.min(1, 1 - st.daysLeft / (it.everyDays || 30))));

function dueText(st) {
  if (st.state === 'never') return 'Not logged yet';
  if (st.state === 'late') return `${-st.daysLeft} day${st.daysLeft === -1 ? '' : 's'} overdue`;
  if (st.state === 'due') return 'Due today';
  if (st.daysLeft === 1) return 'Due tomorrow';
  return `Due ${st.daysLeft < 7 ? `in ${st.daysLeft} days` : shortDate(st.due)}`;
}

export default function CareView() {
  useVersion();
  useKind('carelog');
  const weights = useKind('weight');
  useKind('profile');
  const [sheet, setSheet] = useState(null);
  const items = careItems();
  const today = dayKey();
  const sorted = [...items].sort((a, b) => {
    const sa = careStatus(a);
    const sb = careStatus(b);
    const v = (s) => (s.daysLeft == null ? 9999 : s.daysLeft);
    return v(sa) - v(sb);
  });
  const ws = [...weights].sort((a, b) => b.date.localeCompare(a.date));
  const due = items.filter((it) => ['late', 'due'].includes(careStatus(it, today).state)).length;
  const latest = ws[0];
  const prev = ws[1];

  return (
    <div className="view">
      <header className="view-head">
        <h1>Care</h1>
        <button className="btn ghost small" onClick={() => setSheet({ type: 'item' })}>
          <Icon name="plus" size={16} /> Item
        </button>
      </header>

      {items.length === 0 ? (
        <Empty icon="care" title="No care items">Add flea & tick, heartworm, nail trims, baths, brushing and groomer visits.</Empty>
      ) : (
        <Fold id="care" title="Routine" summary={due ? `${due} due` : 'All caught up'}>
        <ul className="care-list">
          {sorted.map((it) => {
            const st = careStatus(it, today);
            const doneToday = st.last && dayKey(st.last.at) === today;
            const s = it.type === 'brush' ? streak(it.id) : 0;
            return (
              <li key={it.id} className={`care st-${doneToday ? 'done' : st.state}`} style={{ '--p': cycle(it, st) }}>
                <button className="care-main" onClick={() => setSheet({ type: 'item', existing: it })}>
                  <span className="care-icon"><Icon name={ICON[it.type] || 'care'} size={20} /></span>
                  <span className="care-text">
                    <b>{it.name}</b>
                    <small>
                      {doneToday ? `Done today · ${nameOf(st.last.by)}` : dueText(st)}
                      {it.type === 'brush' && s > 1 ? ` · ${s}-day streak` : ''}
                      {!doneToday && st.last && it.type !== 'brush' ? ` · last ${shortDate(dayKey(st.last.at))}` : ''}
                    </small>
                    {it.type === 'groomer' && it.nextDate && it.nextDate >= today && <small className="appt">Appointment {longDate(it.nextDate)}</small>}
                  </span>
                </button>
                <button className={`done-btn${doneToday ? ' on' : ''}`} disabled={doneToday && it.type === 'brush'} onClick={() => logCare(it)} aria-label={`Log ${it.name}`}>
                  <Icon name="check" size={20} />
                </button>
              </li>
            );
          })}
        </ul>
        </Fold>
      )}

      <Fold
        id="weight"
        card
        brief
        title="Weight"
        summary={latest ? `${latest.lbs} lb` : null}
        action={
          <button className="btn ghost small" onClick={() => setSheet({ type: 'weight' })}>
            <Icon name="plus" size={16} /> Weigh-in
          </button>
        }
      >
        {latest ? (
          <>
            <div className="weight-now">
              <b>{latest.lbs}</b>
              <span>lb</span>
              {prev && (
                <small className={latest.lbs >= prev.lbs ? 'up' : 'down'}>
                  {latest.lbs >= prev.lbs ? '+' : ''}
                  {(latest.lbs - prev.lbs).toFixed(1)} since {shortDate(prev.date)}
                </small>
              )}
            </div>
            <WeightChart weights={ws} />
            <AdultEstimate weights={ws} />
            <Fold id="weighins" sub start={false} title="Weigh-ins" summary={String(ws.length)}>
            <ul className="weights">
              {ws.slice(0, 12).map((w) => (
                <li key={w.id}>
                  <button onClick={() => setSheet({ type: 'weight', existing: w })}>
                    <span>{longDate(w.date)}</span>
                    <span className="muted">{w.note}</span>
                    <b>{w.lbs} lb</b>
                  </button>
                </li>
              ))}
            </ul>
            </Fold>
          </>
        ) : (
          <Empty icon="scale" title="No weigh-ins yet">Weigh him every week or two to watch him grow.</Empty>
        )}
      </Fold>

      <VetRecords />

      {sheet && sheet.type === 'item' && <CareItemSheet existing={sheet.existing} onClose={() => setSheet(null)} />}
      {sheet && sheet.type === 'weight' && <WeightSheet existing={sheet.existing} onClose={() => setSheet(null)} />}
    </div>
  );
}

function AdultEstimate({ weights }) {
  const bday = profile().birthday;
  if (!bday) return <p className="muted small">Add his birthday in Settings to see how big he’ll get.</p>;
  const est = adultEstimate(weights, bday);
  if (!est) return null;
  return (
    <div className="adult-est">
      <div className="adult-head">
        <span>
          <small>Estimated grown weight</small>
          <b>
            {Math.round(est.low)}–{Math.round(est.high)} <span>lb</span>
          </b>
        </span>
        <span className="muted small">most likely ~{Math.round(est.adult)} lb</span>
      </div>
      <GrowthChart weights={weights} birthday={bday} est={est} />
      <p className="muted small">A rough guide from {est.from} weigh-in{est.from === 1 ? '' : 's'} and a typical large-doodle growth curve. It narrows as he gets older; your vet can tell you more.</p>
    </div>
  );
}
