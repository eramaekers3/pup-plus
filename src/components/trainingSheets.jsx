import { useState } from 'react';
import { Sheet, Field, Icon, Seg } from './ui.jsx';
import { put, get, useKind } from '../store.js';
import { nameOf } from '../session.js';
import { removeWithUndo } from '../model.js';
import { SETTINGS, NEED, commands, mastery, saveSession, sessions } from '../training.js';
import { focusFor, addFocus, removeFocus, isFull } from '../focus.js';
import { toLocalInput, fromLocalInput, dayLabel, dayKey } from '../lib/dates.js';

function Stepper({ value, onChange, label }) {
  return (
    <span className="stepper" aria-label={label}>
      <button type="button" onClick={() => onChange(Math.max(0, value - 1))} aria-label={`Less ${label}`}>
        −
      </button>
      <input type="number" inputMode="numeric" min="0" value={value || ''} placeholder="0" onChange={(e) => onChange(Math.max(0, parseInt(e.target.value || '0', 10) || 0))} />
      <button type="button" onClick={() => onChange(value + 1)} aria-label={`More ${label}`}>
        +
      </button>
    </span>
  );
}

const SETTING_OPTS = SETTINGS.map((s) => ({ id: s.id, name: s.name }));

/** End-of-session summary: for each command you worked on, how many he got out of how many tries. */
export function SessionSheet({ onClose, existing }) {
  const cmds = commands()
    .map((c) => ({ c, f: focusFor(c.id) }))
    .sort((a, b) => (a.f ? a.f.rank : 9) - (b.f ? b.f.rank : 9))
    .map((x) => x.c);
  const [setting, setSetting] = useState(existing ? existing.setting || 0 : +(sessionStorage.getItem('pup.trainSetting') || 0));
  const [counts, setCounts] = useState(() => {
    const m = {};
    if (existing) for (const r of existing.results || []) m[r.commandId] = { hit: r.hit, tries: r.tries };
    return m;
  });
  const [minutes, setMinutes] = useState(existing && existing.minutes ? String(existing.minutes) : '');
  const [note, setNote] = useState(existing ? existing.note || '' : '');
  const [at, setAt] = useState(toLocalInput(existing ? existing.at : new Date().toISOString()));
  const set = (id, k, v) =>
    setCounts((c) => {
      const cur = { hit: 0, tries: 0, ...(c[id] || {}) };
      cur[k] = v;
      if (k === 'hit' && v > cur.tries) cur.tries = v; // a hit is also a try
      if (k === 'tries' && cur.hit > v) cur.hit = v;
      return { ...c, [id]: cur };
    });
  const results = Object.entries(counts).map(([commandId, r]) => ({ commandId, ...r }));
  const any = results.some((r) => r.tries > 0);
  const total = results.reduce((a, r) => [a[0] + r.hit, a[1] + r.tries], [0, 0]);

  return (
    <Sheet
      title={existing ? 'Edit session' : 'Training session'}
      onClose={onClose}
      actions={(close) => (
        <>
          {existing && (
            <button className="btn ghost danger" onClick={() => { removeWithUndo(existing.id, 'Session deleted'); close(); }}>
              Delete
            </button>
          )}
          <button
            className="btn primary"
            disabled={!any}
            onClick={() => {
              sessionStorage.setItem('pup.trainSetting', String(setting));
              saveSession({ setting, minutes: +minutes || 0, note: note.trim(), results, at: fromLocalInput(at), existing });
              close();
            }}
          >
            Save{any ? ` · ${total[0]}/${total[1]}` : ''}
          </button>
        </>
      )}
    >
      <Field label="Where">
        <Seg value={setting} options={SETTING_OPTS} onChange={setSetting} small />
        <span className="field-hint">{SETTINGS[setting].hint}</span>
      </Field>
      <div className="session-rows">
        <div className="session-head">
          <span />
          <small>Got it</small>
          <small>Tries</small>
        </div>
        {cmds.map((c) => {
          const r = counts[c.id] || { hit: 0, tries: 0 };
          const lvl = mastery(c.id).level;
          return (
            <div key={c.id} className={`session-row${r.tries ? ' on' : ''}`}>
              <span className="sr-word">
                <b>{c.word}</b>
                <small>{focusFor(c.id) && <span className="focus-tag">Focus #{focusFor(c.id).rank} · </span>}{lvl >= 4 ? 'Mastered' : lvl === setting ? 'This level' : lvl < setting ? `Still on ${SETTINGS[lvl].name}` : `Past ${SETTINGS[setting].name}`}</small>
              </span>
              <Stepper value={r.hit} onChange={(v) => set(c.id, 'hit', v)} label={`${c.word} got it`} />
              <Stepper value={r.tries} onChange={(v) => set(c.id, 'tries', v)} label={`${c.word} tries`} />
            </div>
          );
        })}
      </div>
      <div className="two">
        <Field label="Minutes">
          <input className="input" type="number" inputMode="numeric" placeholder="10" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </Field>
        <Field label="When">
          <input className="input" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
        </Field>
      </div>
      <Field label="Notes">
        <input className="input" placeholder="Distracted by the neighbor's dog" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Sheet>
  );
}

export function MasteryBar({ m, compact }) {
  return (
    <div className={`mastery${compact ? ' compact' : ''}`} role="img" aria-label={`${Math.round(m.overall * 100)}% mastered`}>
      {SETTINGS.map((s, i) => {
        const fill = i < m.level ? 1 : i === m.level ? m.levels[i].progress : 0;
        return (
          <span key={s.id} className={`seg-bar${i < m.level ? ' done' : i === m.level ? ' now' : ''}`}>
            <span style={{ width: `${Math.round(fill * 100)}%` }} />
          </span>
        );
      })}
    </div>
  );
}

export function CommandSheet({ onClose, existing }) {
  const [word, setWord] = useState(existing ? existing.word : '');
  const [action, setAction] = useState(existing ? existing.action || '' : '');
  const [notes, setNotes] = useState(existing ? existing.notes || '' : '');
  const m = existing ? mastery(existing.id) : null;
  const recent = existing ? sessions().filter((s) => (s.results || []).some((r) => r.commandId === existing.id)).slice(0, 8) : [];
  return (
    <Sheet
      title={existing ? existing.word : 'New command'}
      onClose={onClose}
      actions={(close) => (
        <>
          {existing && (
            <button className="btn ghost danger" onClick={() => { removeWithUndo(existing.id, `${existing.word} removed`); close(); }}>
              Delete
            </button>
          )}
          <button
            className="btn primary"
            disabled={!word.trim()}
            onClick={() => {
              put('command', { ...(existing || { order: Date.now() }), word: word.trim(), action: action.trim(), notes: notes.trim() });
              close();
            }}
          >
            Save
          </button>
        </>
      )}
    >
      <Field label="Word you say">
        <input className="input" value={word} onChange={(e) => setWord(e.target.value)} placeholder="Heel" autoFocus={!existing} />
      </Field>
      <Field label="Action / hand signal">
        <input className="input" value={action} onChange={(e) => setAction(e.target.value)} placeholder="Point to your left leg" />
      </Field>
      {existing && <FocusToggle command={existing} />}
      <Field label="How we teach it">
        <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Lure with a treat at the knee, mark with 'yes'" />
      </Field>
      {m && (
        <div className="levels">
          <h3>
            Mastery <span className="muted">· {Math.round(m.overall * 100)}%</span>
          </h3>
          {SETTINGS.map((s, i) => {
            const l = m.levels[i];
            const state = i < m.level ? 'done' : i === m.level ? 'now' : 'later';
            return (
              <div key={s.id} className={`level-row ${state}`}>
                <span className="lv-dot">{state === 'done' ? <Icon name="check" size={14} /> : i + 1}</span>
                <div className="grow">
                  <div className="lv-top">
                    <b>{s.name}</b>
                    <small>{l.reps ? `${Math.round(l.rate * 100)}%` : ''}</small>
                  </div>
                  <span className="lv-bar"><span style={{ width: `${Math.round((state === 'done' ? 1 : l.progress) * 100)}%` }} /></span>
                  <small className="muted">
                    {state === 'done'
                      ? `Passed · ${l.reps} recent reps, ${Math.round(l.rate * 100)}%`
                      : `${Math.min(l.reps, NEED.reps)}/${NEED.reps} reps · ${Math.min(l.days, NEED.days)}/${NEED.days} days · ${l.reps ? Math.round(l.rate * 100) : 0}% (need ${NEED.rate * 100}%)`}
                  </small>
                </div>
              </div>
            );
          })}
          <p className="muted small">A level passes at {NEED.rate * 100}%+ over his last {NEED.window} reps there, with at least {NEED.reps} reps on {NEED.days} different days.</p>
        </div>
      )}
      {recent.length > 0 && (
        <div className="history">
          <h3>Recent</h3>
          {recent.map((s) => {
            const r = s.results.find((x) => x.commandId === existing.id);
            return (
              <div key={s.id} className="history-row">
                <span>{dayLabel(dayKey(s.at))}</span>
                <span className="muted">
                  {SETTINGS[s.setting || 0].name} · {nameOf(s.by)}
                </span>
                <b>
                  {r.hit}/{r.tries}
                </b>
              </div>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}

function FocusToggle({ command }) {
  useKind('focus');
  const f = focusFor(command.id);
  const blocked = !f && isFull();
  return (
    <label className="toggle-row">
      <span>
        <b>{f ? `Priority focus #${f.rank}` : 'Priority focus'}</b>
        <small>{blocked ? 'You already have 3 focuses. Finish or remove one first.' : 'Shows at the top of Training and first in sessions'}</small>
      </span>
      <input type="checkbox" checked={!!f} disabled={blocked} onChange={() => (f ? removeFocus(f) : addFocus({ commandId: command.id }))} />
    </label>
  );
}

export const commandWord = (id) => (get(id) || {}).word || '?';
