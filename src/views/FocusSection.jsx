import { useState } from 'react';
import { Icon, Sheet, Field, Seg, Fold } from '../components/ui.jsx';
import { MasteryBar } from '../components/trainingSheets.jsx';
import { useKind, useVersion, get } from '../store.js';
import { nameOf } from '../session.js';
import { SETTINGS, NEED, commands, mastery } from '../training.js';
import {
  MAX_FOCUS,
  SUGGESTED,
  activeFocus,
  doneFocus,
  focusTitle,
  addFocus,
  updateFocus,
  setRank,
  completeFocus,
  reopenFocus,
  removeFocus,
  practicedToday,
  togglePracticedToday,
  practiceStats,
} from '../focus.js';
import { dayLabel, dayKey } from '../lib/dates.js';

/** What a command still needs to pass its current level, in a few words. */
function nextStep(m) {
  if (m.level >= 4) return 'Mastered everywhere. Mark it done?';
  const l = m.levels[m.level];
  const need = [];
  if (l.reps < NEED.reps) need.push(`${NEED.reps - l.reps} more reps`);
  if (l.days < NEED.days) need.push(`${NEED.days - l.days} more day${NEED.days - l.days === 1 ? '' : 's'}`);
  if (l.reps && l.rate < NEED.rate) need.push(`${Math.round(l.rate * 100)}% → ${NEED.rate * 100}%`);
  return `${SETTINGS[m.level].name}: ${need.join(' · ') || 'almost there'}`;
}

export default function FocusSection() {
  useVersion();
  useKind('focus');
  useKind('command');
  useKind('session');
  const [sheet, setSheet] = useState(null);
  const active = activeFocus();
  const done = doneFocus();

  return (
    <>
    <Fold
      id="focus"
      title="Priority focus"
      brief={active.length > 0}
      summary={active.length ? active.map(focusTitle).join(', ') : 'None yet'}
      action={
        active.length > 0 && active.length < MAX_FOCUS ? (
          <button className="icon-btn small" onClick={() => setSheet({ add: true })} aria-label="Add a focus">
            <Icon name="plus" size={18} />
          </button>
        ) : null
      }
    >
      {active.length === 0 ? (
        <button className="focus-empty" onClick={() => setSheet({ add: true })}>
          <Icon name="flag" size={22} />
          <span>
            <b>Pick what matters most</b>
            <small>Choose up to {MAX_FOCUS} things to work on first, so you’re both training the same priorities.</small>
          </span>
        </button>
      ) : (
        <ol className="focus-list">
          {active.map((f) => {
            const m = f.commandId ? mastery(f.commandId) : null;
            const ps = !m ? practiceStats(f) : null;
            const today = !m && practicedToday(f);
            return (
              <li key={f.id}>
                <div className={`focus-card${m && m.level >= 4 ? ' ready' : ''}`}>
                  <button className="focus-main" onClick={() => setSheet({ focus: f })}>
                    <span className="focus-rank">{f.rank}</span>
                    <span className="focus-text">
                      <b>{focusTitle(f)}</b>
                      <small>{m ? nextStep(m) : ps.total ? `${ps.week}/7 days this week${ps.streak > 1 ? ` · ${ps.streak}-day streak` : ''}` : f.why || 'Tap Today each day you practice'}</small>
                    </span>
                  </button>
                  {m ? (
                    <span className="focus-pct">{Math.round(m.overall * 100)}%</span>
                  ) : (
                    <button className={`focus-today${today ? ' on' : ''}`} onClick={() => togglePracticedToday(f)} aria-pressed={today}>
                      {today ? <Icon name="check" size={16} /> : null} Today
                    </button>
                  )}
                </div>
                {m && <MasteryBar m={m} compact />}
                {!m && (
                  <div className="week-dots" aria-hidden="true">
                    {Array.from({ length: 7 }, (_, i) => (
                      <i key={i} className={i < ps.week ? 'on' : ''} />
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {done.length > 0 && (
        <details className="focus-done">
          <summary>Finished · {done.length}</summary>
          <ul>
            {done.map((f) => (
              <li key={f.id}>
                <Icon name="check" size={16} />
                <span className="grow">{focusTitle(f)}</span>
                <small className="muted">{dayLabel(dayKey(f.doneAt))}</small>
                <button className="btn ghost small" onClick={() => reopenFocus(f)}>Reopen</button>
              </li>
            ))}
          </ul>
        </details>
      )}

    </Fold>
    {sheet && sheet.add && <AddFocusSheet onClose={() => setSheet(null)} />}
    {sheet && sheet.focus && <FocusSheet focus={sheet.focus} onClose={() => setSheet(null)} />}
    </>
  );
}

function AddFocusSheet({ onClose }) {
  const cmds = commands();
  const taken = new Set(activeFocus().map((f) => (f.commandId ? `c:${f.commandId}` : `t:${(f.title || '').toLowerCase()}`)));
  const [title, setTitle] = useState('');
  const [why, setWhy] = useState('');
  const left = MAX_FOCUS - activeFocus().length;

  const cmdByWord = (w) => cmds.find((c) => c.word.toLowerCase() === w.toLowerCase());
  const pick = (close, s) => {
    const c = s.command && cmdByWord(s.command);
    addFocus(c ? { commandId: c.id, why: s.why } : { title: s.title, why: s.why });
    close();
  };

  return (
    <Sheet
      title="Add a focus"
      onClose={onClose}
      actions={(close) => (
        <button className="btn primary" disabled={!title.trim()} onClick={() => pick(close, { title: title.trim(), why: why.trim() })}>
          Add your own
        </button>
      )}
    >
      {(close) => (
        <>
          <p className="muted small">{left} spot{left === 1 ? '' : 's'} left. Fewer priorities means faster progress on each.</p>

          <h3 className="sub-head">Common puppy priorities</h3>
          <div className="chips">
            {SUGGESTED.filter((s) => {
              const c = s.command && cmdByWord(s.command);
              return !taken.has(c ? `c:${c.id}` : `t:${s.title.toLowerCase()}`);
            }).map((s) => (
              <button key={s.title} className="chip" onClick={() => pick(close, s)}>
                {s.title}
              </button>
            ))}
          </div>

          {cmds.length > 0 && (
            <>
              <h3 className="sub-head">Your commands</h3>
              <div className="chips">
                {cmds
                  .filter((c) => !taken.has(`c:${c.id}`))
                  .map((c) => {
                    const m = mastery(c.id);
                    return (
                      <button key={c.id} className="chip" onClick={() => { addFocus({ commandId: c.id }); close(); }}>
                        {c.word} <small className="chip-count">{m.level >= 4 ? '✓' : `${Math.round(m.overall * 100)}%`}</small>
                      </button>
                    );
                  })}
              </div>
            </>
          )}

          <h3 className="sub-head">Or your own</h3>
          <Field label="Goal">
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Stop jumping on guests" />
          </Field>
          <Field label="Plan / why">
            <input className="input" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Turn away when he jumps, treat 4 paws on the floor" />
          </Field>
        </>
      )}
    </Sheet>
  );
}

function FocusSheet({ focus, onClose }) {
  useKind('focus');
  const f = get(focus.id) || focus;
  const isCmd = !!f.commandId;
  const m = isCmd ? mastery(f.commandId) : null;
  const ps = !isCmd ? practiceStats(f) : null;
  const [title, setTitle] = useState(f.title || '');
  const [why, setWhy] = useState(f.why || '');
  const n = activeFocus().length;
  const rankOpts = Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `#${i + 1}` }));

  return (
    <Sheet
      title={focusTitle(f)}
      onClose={onClose}
      actions={(close) => (
        <>
          <button className="btn ghost danger" onClick={() => { removeFocus(f); close(); }}>
            Remove
          </button>
          <button className="btn ghost" onClick={() => { completeFocus(f); close(); }}>
            <Icon name="check" size={16} /> Done
          </button>
          <button
            className="btn primary"
            disabled={!isCmd && !title.trim()}
            onClick={() => {
              updateFocus(f, { title: isCmd ? f.title : title.trim(), why: why.trim() || undefined });
              close();
            }}
          >
            Save
          </button>
        </>
      )}
    >
      {n > 1 && (
        <Field label="Priority">
          <Seg value={f.rank} options={rankOpts} onChange={(r) => setRank(f, r)} small />
        </Field>
      )}
      {!isCmd && (
        <Field label="Goal">
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
      )}
      <Field label="Plan / why">
        <textarea className="input" rows={2} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="How you're both working on it" />
      </Field>

      {isCmd && m && (
        <div className="levels">
          <h3>
            Progress <span className="muted">· {Math.round(m.overall * 100)}%</span>
          </h3>
          <MasteryBar m={m} />
          <p className="muted small">{nextStep(m)}</p>
          <p className="muted small">Log reps for it in a training session. Focus commands show first there.</p>
        </div>
      )}

      {!isCmd && ps && (
        <div className="levels">
          <h3>Practice</h3>
          <div className="since">
            <div><small>This week</small><b>{ps.week}<span className="unit">/7</span></b></div>
            <div><small>Streak</small><b>{ps.streak}<span className="unit"> d</span></b></div>
            <div><small>Total</small><b>{ps.total}<span className="unit"> d</span></b></div>
          </div>
          <button className={`btn ${practicedToday(f) ? 'ghost' : 'primary'} small add-walk`} onClick={() => togglePracticedToday(f)}>
            {practicedToday(f) ? 'Practiced today ✓ (undo)' : 'Mark practiced today'}
          </button>
        </div>
      )}
      <p className="muted small">Added {dayLabel(dayKey(f.created || f.at || new Date().toISOString())).toLowerCase()}{f.by ? ` by ${nameOf(f.by)}` : ''}</p>
    </Sheet>
  );
}
