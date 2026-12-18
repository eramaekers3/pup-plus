import { useState } from 'react';
import { Icon, Empty, Who, Fold } from '../components/ui.jsx';
import { BehaviorSheet, LEVELS } from '../components/sheets.jsx';
import { HBars } from '../components/charts.jsx';
import { useKind } from '../store.js';
import { nameOf } from '../session.js';
import { BEHAVIORS, behaviorName } from '../model.js';
import { dayKey, dayLabel, clock } from '../lib/dates.js';

const DAYS = 3;

/** `adding` opens a new note from the page's own button; `onAdded` is called when it closes. */
export default function BehaviorSection({ adding, onAdded }) {
  const notes = useKind('behavior');
  const potty = useKind('potty');
  const [sheet, setSheet] = useState(null);
  const [filter, setFilter] = useState('all');
  const [days, setDays] = useState(DAYS);
  const since = Date.now() - 14 * 86400000;
  const recent = notes.filter((n) => new Date(n.at).getTime() >= since);
  const accidents = potty.filter((p) => p.inside && new Date(p.at).getTime() >= since).length;
  const counts = [{ label: 'Potty inside', value: accidents }, ...BEHAVIORS.map((b) => ({ label: b.name, value: recent.filter((n) => n.type === b.id).length }))].filter((c) => c.value > 0);
  const shown = [...notes].filter((n) => filter === 'all' || n.type === filter).sort((a, b) => b.at.localeCompare(a.at));
  const byDay = [];
  for (const n of shown) {
    const k = dayKey(n.at);
    const g = byDay[byDay.length - 1];
    if (g && g.day === k) g.items.push(n);
    else byDay.push({ day: k, items: [n] });
  }
  // What's worked before, for the type you're looking at.
  const worked = filter !== 'all' && filter !== 'good' ? notes.filter((n) => n.type === filter && n.worked).slice(0, 4) : [];
  const used = new Set(notes.map((n) => n.type));

  return (
    <section className="train-tab">
      {counts.length > 0 && (
        <Fold id="behavior" brief title="Last 2 weeks" summary={counts.map((c) => `${c.label} ${c.value}`).join(', ')}>
          <div className="card"><HBars values={counts} /></div>
        </Fold>
      )}

      {notes.length > 0 && (
        <div className="chips scroll">
          <button className={`chip${filter === 'all' ? ' on' : ''}`} onClick={() => setFilter('all')}>All</button>
          {BEHAVIORS.filter((b) => used.has(b.id)).map((b) => (
            <button key={b.id} className={`chip${filter === b.id ? ' on' : ''}`} onClick={() => setFilter(b.id)}>
              {b.name}
            </button>
          ))}
        </div>
      )}

      {worked.length > 0 && (
        <section className="card worked">
          <h3>What’s worked for {behaviorName(filter).toLowerCase()}</h3>
          <ul>
            {worked.map((w) => (
              <li key={w.id}>{w.worked}</li>
            ))}
          </ul>
        </section>
      )}

      {byDay.length === 0 ? (
        <Empty icon="notes" title="No behavior notes yet">The Bad button on Today logs barking, biting and accidents. Add good moments here.</Empty>
      ) : (
        byDay.slice(0, days).map((g) => (
          <Fold key={g.day} sub title={dayLabel(g.day)} summary={`${g.items.length} note${g.items.length === 1 ? '' : 's'}`}>
            {g.items.map((n) => (
              <button key={n.id} className={`note-card${n.type === 'good' ? ' good' : ''}`} onClick={() => setSheet({ existing: n })}>
                <div className="note-top">
                  <b>{behaviorName(n.type)}</b>
                  {n.level && n.type !== 'good' ? <span className={`lvl l${n.level}`}>{LEVELS.find((l) => l.id === n.level)?.name}</span> : null}
                  <span className="muted small">{clock(n.at)}</span>
                  <Who name={nameOf(n.by)} />
                </div>
                {n.note && <p>{n.note}</p>}
                {n.worked && (
                  <p className="worked-line">
                    <Icon name="check" size={14} /> {n.worked}
                  </p>
                )}
              </button>
            ))}
          </Fold>
        ))
      )}

      {byDay.length > days && (
        <button className="btn ghost small add-walk" onClick={() => setDays(days + 7)}>Show older</button>
      )}

      {sheet && <BehaviorSheet existing={sheet.existing} onClose={() => setSheet(null)} />}
      {adding && <BehaviorSheet onClose={onAdded} />}
    </section>
  );
}
