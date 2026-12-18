import { useState } from 'react';
import { Icon, Sheet, Field, Seg, Fold } from '../components/ui.jsx';
import { put, useKind, useVersion } from '../store.js';
import { nameOf } from '../session.js';
import { profile, removeWithUndo } from '../model.js';
import { CATS, GOAL, REACTIONS, items, itemStatus, exposures, logExposure, windowInfo } from '../social.js';
import { dayLabel, dayKey, clock } from '../lib/dates.js';

/** `adding` opens the add sheet from the page's own button; `onAdded` is called when it closes. */
export default function SocialSection({ adding, onAdded }) {
  useVersion();
  useKind('social');
  useKind('socialitem');
  useKind('profile');
  const [cat, setCat] = useState('people');
  const [sheet, setSheet] = useState(null);
  const all = items();
  const done = all.filter((i) => itemStatus(i.key).done).length;
  const started = all.filter((i) => itemStatus(i.key).total > 0).length;
  const win = windowInfo(profile().birthday);
  const shown = all.filter((i) => i.cat === cat);

  return (
    <section className="train-tab">
      <p className="train-sum"><b>{done} of {all.length}</b> done{started > done ? ` · ${started - done} started` : ''}</p>
      <div className="social-progress">
        <span className="lv-bar"><span style={{ width: `${(done / all.length) * 100}%` }} /></span>
        <span className="lv-bar ghost"><span style={{ width: `${(started / all.length) * 100}%` }} /></span>
      </div>
      {win && (
        <details className={`note tip${win.daysLeft > 0 && win.daysLeft <= 21 ? ' urgent' : ''}`}>
          <summary>{win.daysLeft > 0 ? `Best window closes in ${win.daysLeft} day${win.daysLeft === 1 ? '' : 's'}` : 'Past 16 weeks, still worth doing'}</summary>
          {win.daysLeft > 0
            ? `The best window for this closes in about ${win.daysLeft} days (16 weeks old). Aim for lots of short, happy exposures. Until his shots are done, carry him where unknown dogs go and only meet healthy, vaccinated dogs.`
            : `He's past the 16-week window, but it still helps a lot. Keep going, especially with anything he's unsure about.`}
        </details>
      )}
      <Fold id="social" title="Checklist" summary={CATS.find((c) => c.id === cat).name} brief>
      <div className="chips scroll">
        {CATS.map((c) => {
          const its = all.filter((i) => i.cat === c.id);
          const d = its.filter((i) => itemStatus(i.key).done).length;
          return (
            <button key={c.id} className={`chip${cat === c.id ? ' on' : ''}`} onClick={() => setCat(c.id)}>
              {c.name} <small className="chip-count">{d}/{its.length}</small>
            </button>
          );
        })}
      </div>
      <ul className="social-list">
        {shown.map((i) => {
          const st = itemStatus(i.key);
          return (
            <li key={i.key}>
              <button className={`social-item${st.done ? ' done' : ''}${st.worry ? ' worry' : ''}`} onClick={() => setSheet({ item: i })}>
                <span className="dots">
                  {Array.from({ length: GOAL }, (_, k) => (
                    <i key={k} className={k < st.goodCount ? 'on' : ''} />
                  ))}
                </span>
                <span className="si-name">
                  <b>{i.name}</b>
                  {st.last && <small>{REACTIONS.find((r) => r.id === st.last.reaction).emoji} {dayLabel(dayKey(st.last.at))}</small>}
                </span>
                {st.done && <Icon name="check" size={18} />}
              </button>
            </li>
          );
        })}
      </ul>
      </Fold>
      {sheet && sheet.item && <ExposureSheet item={sheet.item} onClose={() => setSheet(null)} />}
      {adding && <AddItemSheet cat={cat} onClose={onAdded} />}
    </section>
  );
}

function ExposureSheet({ item, onClose }) {
  const [note, setNote] = useState('');
  const ex = exposures(item.key);
  const st = itemStatus(item.key);
  return (
    <Sheet title={item.name} onClose={onClose}>
      {(close) => (
        <>
          <p className="muted small">
            {st.done ? 'Done. Keep it up now and then so it stays easy.' : `${st.goodCount} of ${GOAL} good exposures. Keep it short and happy, with treats; stop before he gets worried.`}
          </p>
          <div className="choice-grid four">
            {REACTIONS.map((r) => (
              <button
                key={r.id}
                className={`choice react-${r.id}`}
                onClick={() => {
                  logExposure(item, r.id, note.trim());
                  close();
                }}
              >
                <span className="big-emo">{r.emoji}</span>
                {r.name}
              </button>
            ))}
          </div>
          <Field label="Note (optional, before you tap)">
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Hid behind me at first, then sniffed" />
          </Field>
          {ex.length > 0 && (
            <div className="history">
              <h3>History</h3>
              {ex.slice(0, 20).map((e) => (
                <div key={e.id} className="history-row">
                  <span>{REACTIONS.find((r) => r.id === e.reaction).emoji}</span>
                  <span className="muted">
                    {dayLabel(dayKey(e.at))} {clock(e.at)} · {nameOf(e.by)}
                    {e.note ? ` · ${e.note}` : ''}
                  </span>
                  <button className="icon-btn small" aria-label="Delete" onClick={() => removeWithUndo(e.id, 'Removed')}>
                    <Icon name="x" size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {item.custom && (
            <button
              className="btn ghost danger small"
              onClick={() => {
                removeWithUndo(item.key, `${item.name} removed`);
                close();
              }}
            >
              Remove from checklist
            </button>
          )}
        </>
      )}
    </Sheet>
  );
}

function AddItemSheet({ cat: start, onClose }) {
  const [name, setName] = useState('');
  const [cat, setCat] = useState(start);
  return (
    <Sheet
      title="Add to checklist"
      onClose={onClose}
      actions={(close) => (
        <button
          className="btn primary"
          disabled={!name.trim()}
          onClick={() => {
            put('socialitem', { name: name.trim(), cat });
            close();
          }}
        >
          Add
        </button>
      )}
    >
      <Field label="What">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Skateboards" autoFocus />
      </Field>
      <Seg value={cat} options={CATS.slice(0, 3).map((c) => ({ id: c.id, name: c.name }))} onChange={setCat} small />
      <Seg value={cat} options={CATS.slice(3).map((c) => ({ id: c.id, name: c.name }))} onChange={setCat} small />
    </Sheet>
  );
}
