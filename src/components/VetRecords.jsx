// Shots & vet records: what he's had (kept as history) and what's next (an editable plan).
//   vetrec { name, type: 'vaccine'|'deworm'|'prevention'|'test'|'exam', date, status: 'given'|'planned', where?, note? }
import { useState } from 'react';
import { Icon, Sheet, Field, Seg, Empty, Fold } from './ui.jsx';
import { put, useKind } from '../store.js';
import { removeWithUndo } from '../model.js';
import { pingPartner } from '../lib/push.js';
import { myName, pupName } from '../session.js';
import { toast } from './toast.js';
import { vetInfo } from '../vetInfo.js';
import { dayKey, daysBetween, longDate, shortDate } from '../lib/dates.js';

export const REC_TYPES = [
  { id: 'vaccine', name: 'Vaccine', icon: 'pill' },
  { id: 'deworm', name: 'Dewormer', icon: 'pill' },
  { id: 'prevention', name: 'Prevention', icon: 'care' },
  { id: 'test', name: 'Test', icon: 'notes' },
  { id: 'exam', name: 'Exam', icon: 'care' },
];
const typeOf = (id) => REC_TYPES.find((t) => t.id === id) || REC_TYPES[0];

function dueText(date) {
  const d = daysBetween(dayKey(), date);
  if (d < 0) return `${-d} day${d === -1 ? '' : 's'} overdue`;
  if (d === 0) return 'Due today';
  if (d === 1) return 'Due tomorrow';
  if (d < 14) return `Due in ${d} days`;
  return `Due ${longDate(date)}`;
}

export default function VetRecords() {
  const recs = useKind('vetrec');
  const [sheet, setSheet] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const plan = recs.filter((r) => r.status === 'planned').sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  const given = recs.filter((r) => r.status !== 'planned').sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
  // History grouped by visit day.
  const visits = [];
  for (const r of given) {
    const v = visits[visits.length - 1];
    if (v && v.date === r.date) v.items.push(r);
    else visits.push({ date: r.date, where: r.where, items: [r] });
  }
  const shown = showAll ? visits : visits.slice(0, 3);
  const markGiven = (r) => {
    put('vetrec', { ...r, status: 'given', date: dayKey(), planned: r.date });
    toast(`${r.name} done`, { undo: () => put('vetrec', r) });
    pingPartner(`${pupName()} got ${r.name}`, `Logged by ${myName()}`, 'vet');
  };

  return (
    <>
    <Fold
      id="vet"
      card
      brief
      title="Shots & vet"
      summary={plan.length ? `Next ${shortDate(plan[0].date)}` : null}
      action={
        <button className="btn ghost small" onClick={() => setSheet({})}>
          <Icon name="plus" size={16} /> Add
        </button>
      }
    >

      {recs.length === 0 && <Empty icon="pill" title="No records yet">Add shots, dewormers and vet visits, or the plan your vet gave you.</Empty>}

      {plan.length > 0 && (
        <Fold id="vet-plan" sub title="Coming up" summary={String(plan.length)}>
          <ul className="vet-list">
            {plan.map((r) => {
              const late = r.date < dayKey();
              const soon = !late && daysBetween(dayKey(), r.date) <= 7;
              return (
                <li key={r.id} className={`vet-item planned${late ? ' late' : soon ? ' soon' : ''}`}>
                  <button className="vet-main" onClick={() => setSheet({ existing: r })}>
                    <span className="care-icon"><Icon name={typeOf(r.type).icon} size={18} /></span>
                    <span className="care-text">
                      <b>{r.name}</b>
                      <small>{dueText(r.date)}{r.note ? ` · ${r.note}` : ''}</small>
                      {vetInfo(r.name) && <small className="vet-what">{vetInfo(r.name).what}</small>}
                    </span>
                  </button>
                  <button className="done-btn" onClick={() => markGiven(r)} aria-label={`Mark ${r.name} done`}>
                    <Icon name="check" size={20} />
                  </button>
                </li>
              );
            })}
          </ul>
        </Fold>
      )}

      {visits.length > 0 && (
        <Fold id="vet-history" sub start={false} title="History" summary={`${visits.length} visit${visits.length === 1 ? '' : 's'}`}>
          <div className="visits">
            {shown.map((v) => (
              <div key={v.date} className="visit">
                <div className="visit-head">
                  <b>{longDate(v.date)}</b>
                  {v.where && <small className="muted">{v.where}</small>}
                </div>
                {v.items.map((r) => (
                  <button key={r.id} className="visit-row" onClick={() => setSheet({ existing: r })}>
                    <Icon name="check" size={14} />
                    <span>{r.name}</span>
                    <small className="muted">{typeOf(r.type).name}</small>
                  </button>
                ))}
              </div>
            ))}
          </div>
          {visits.length > 3 && (
            <button className="btn ghost small add-walk" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Show fewer' : `Show all ${visits.length} visits`}
            </button>
          )}
        </Fold>
      )}
    </Fold>
    {sheet && <VetRecSheet existing={sheet.existing} onClose={() => setSheet(null)} />}
    </>
  );
}

function VetRecSheet({ existing, onClose }) {
  const [name, setName] = useState(existing ? existing.name : '');
  const [type, setType] = useState(existing ? existing.type : 'vaccine');
  const [date, setDate] = useState(existing ? existing.date : dayKey());
  const [status, setStatus] = useState(existing ? existing.status || 'given' : 'planned');
  const [where, setWhere] = useState(existing ? existing.where || '' : '');
  const [note, setNote] = useState(existing ? existing.note || '' : '');
  return (
    <Sheet
      title={existing ? existing.name : 'New record'}
      onClose={onClose}
      actions={(close) => (
        <>
          {existing && (
            <button className="btn ghost danger" onClick={() => { removeWithUndo(existing.id, `${existing.name} removed`); close(); }}>
              Delete
            </button>
          )}
          <button
            className="btn primary"
            disabled={!name.trim() || !date}
            onClick={() => {
              put('vetrec', { ...(existing || {}), name: name.trim(), type, date, status, where: where.trim() || undefined, note: note.trim() || undefined });
              close();
            }}
          >
            Save
          </button>
        </>
      )}
    >
      <Seg value={status} options={[{ id: 'planned', name: 'Coming up' }, { id: 'given', name: 'Done' }]} onChange={setStatus} />
      <Field label="What">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="DHPP (12–14 weeks)" />
      </Field>
      <div className="chips">
        {REC_TYPES.map((t) => (
          <button key={t.id} className={`chip${type === t.id ? ' on' : ''}`} onClick={() => setType(t.id)}>
            {t.name}
          </button>
        ))}
      </div>
      <Field label={status === 'planned' ? 'Due' : 'Given'} hint={status === 'planned' && date ? `${shortDate(date)}` : undefined}>
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Where">
        <input className="input" value={where} onChange={(e) => setWhere(e.target.value)} placeholder="Ehlers Animal Care" />
      </Field>
      <Field label="Notes">
        <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Brand, lot number, reactions" />
      </Field>
      <InfoCard name={name} />
    </Sheet>
  );
}

/** What it is, when, how, what's normal after, and what to watch for. */
export function InfoCard({ name }) {
  const i = vetInfo(name);
  if (!i) return null;
  const rows = [
    ['What it is', i.what],
    ['Timeline', i.when],
    ['How it’s given', i.how],
    ['Normal after', i.after],
    ['Watch for', i.watch],
  ].filter((r) => r[1]);
  return (
    <div className="info-card">
      <h3>About {i.title}</h3>
      {rows.map(([k, v]) => (
        <div key={k} className={`info-row${k === 'Watch for' ? ' warn' : ''}`}>
          <small>{k}</small>
          <p>{v}</p>
        </div>
      ))}
      <p className="muted small">General info. Your vet’s instructions come first.</p>
    </div>
  );
}
