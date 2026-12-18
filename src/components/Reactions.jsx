import { useState } from 'react';
import { useKind } from '../store.js';
import { nameOf } from '../session.js';
import { GOOD, BAD, isNegative, reactionsFor, toggleReaction, myQuick, firstEmoji } from '../reactions.js';

/** The reactions already on an item; tap one to add or take back yours. */
export function ReactionPills({ target, label }) {
  useKind('reaction');
  const rs = reactionsFor(target.id);
  if (!rs.length) return null;
  return (
    <div className="reactions">
      {rs.map((r) => (
        <button key={r.emoji} className={`react-pill${r.mine ? ' mine' : ''}${isNegative(r.emoji) ? ' neg' : ''}`} onClick={() => toggleReaction(target, r.emoji, label)} aria-label={`${r.emoji} from ${r.who.map(nameOf).join(' and ')}`}>
          <span className="emo">{r.emoji}</span>
          {r.count > 1 && <b>{r.count}</b>}
          <small>{r.who.map((w) => nameOf(w).slice(0, 1).toUpperCase()).join('')}</small>
        </button>
      ))}
    </div>
  );
}

/** The button at the end of a logged row: its reactions, or a smiley when there aren't any yet. */
export function ReactButton({ target, label, on, onClick }) {
  useKind('reaction');
  const rs = reactionsFor(target.id);
  const shown = rs.length > 3 ? rs.slice(0, 2) : rs;
  const said = rs.map((r) => `${r.emoji} from ${r.who.map(nameOf).join(' and ')}`).join(', ');
  return (
    <button className={`react-btn${on ? ' on' : ''}${rs.length ? ' has' : ''}`} onClick={onClick} aria-expanded={on} aria-label={rs.length ? `Reactions to ${label}: ${said}` : `React to ${label}`}>
      {rs.length ? (
        <span className="rb-set">
          {shown.map((r) => (
            <span key={r.emoji} className="emo">{r.emoji}</span>
          ))}
          {rs.length > shown.length && <small>+{rs.length - shown.length}</small>}
          {rs.length === 1 && rs[0].count > 1 && <small>{rs[0].count}</small>}
        </span>
      ) : (
        <svg className="icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="12.5" r="7.5" />
          <path d="M8.3 14.3a3.6 3.6 0 0 0 5.4 0M8.8 10.5v.2M13.2 10.5v.2M19 3.5v5M16.5 6h5" />
        </svg>
      )}
    </button>
  );
}

/** Your 5 most-used, plus "more" for any emoji at all. */
export function ReactPicker({ target, label, onDone }) {
  useKind('reaction');
  const [more, setMore] = useState(false);
  const [typed, setTyped] = useState('');
  const here = reactionsFor(target.id);
  const mine = new Set(here.filter((r) => r.mine).map((r) => r.emoji));
  // What's already on it comes first, so you can take yours back or match theirs.
  const quick = [...new Set([...here.map((r) => r.emoji), ...myQuick()])];
  const pick = (e) => {
    toggleReaction(target, e, label);
    onDone && onDone();
  };
  const btn = (e) => (
    <button
      key={e}
      className={`${mine.has(e) ? 'mine' : ''}${isNegative(e) ? ' neg' : ''}`}
      onClick={(ev) => {
        ev.stopPropagation();
        pick(e);
      }}
      aria-label={`React ${e}`}
    >
      {e}
    </button>
  );
  const custom = firstEmoji(typed);
  return (
    <div className={`react-picker${more ? ' open' : ''}`} role="menu">
      <div className="rp-quick">
        {quick.map(btn)}
        <button className="rp-more" onClick={() => setMore(!more)} aria-label={more ? 'Fewer emoji' : 'More emoji'}>
          {more ? '–' : '+'}
        </button>
      </div>
      {more && (
        <div className="rp-more-panel">
          <div className="rp-grid">{GOOD.filter((e) => !quick.includes(e)).map(btn)}</div>
          <div className="rp-grid neg-row">{BAD.filter((e) => !quick.includes(e)).map(btn)}</div>
          <form
            className="rp-any"
            onSubmit={(ev) => {
              ev.preventDefault();
              if (custom) pick(custom);
            }}
          >
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Any emoji 🙂" aria-label="Type any emoji" enterKeyHint="send" />
            <button className="btn small" disabled={!custom}>
              {custom || 'Add'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

/** Pills plus an add button (used in the edit sheet). */
export default function Reactions({ target, label }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="reactions-full">
      <ReactionPills target={target} label={label} />
      {open ? (
        <ReactPicker target={target} label={label} onDone={() => setOpen(false)} />
      ) : (
        <button className="react-add" onClick={() => setOpen(true)} aria-label="Add a reaction">
          <svg className="icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="12.5" r="7.5" />
            <path d="M8.3 14.3a3.6 3.6 0 0 0 5.4 0M8.8 10.5v.2M13.2 10.5v.2M19 3.5v5M16.5 6h5" />
          </svg>
          React
        </button>
      )}
    </div>
  );
}
