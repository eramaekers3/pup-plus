import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useToast, dismissToast, holdToast, pauseToast, resumeToast, updateToast } from './toast.js';
import { get, patch, useVersion } from '../store.js';
import { clock, dayKey, dayLabel, fromLocalInput, shiftTime, toLocalInput } from '../lib/dates.js';
import { pawSVG } from '../lib/logo.js';

export function useNow(ms = 30000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function PawMark({ size = 30, color }) {
  return <span className="paw-mark" style={{ width: size, height: size }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: pawSVG(color, { size, id: `pm${size}` }) }} />;
}

const P = {
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>,
  house: <><path d="M4 11.2 12 4.5l8 6.7V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19v-7.8Z" /></>,
  home: <><path d="M4 11.2 12 4.5l8 6.7V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19v-7.8Z" /><path d="M9.5 20.5v-5.5h5v5.5" /></>,
  care: <><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2Z" /><path d="M12 10.5v5M9.5 13h5" /></>,
  photos: <><rect x="3.5" y="5.5" width="17" height="14" rx="3" /><circle cx="12" cy="12.5" r="3.5" /><path d="M8.5 5.5 10 3.5h4l1.5 2" /></>,
  notes: <><path d="M6 3.5h9l3.5 3.5v13.5H6Z" /><path d="M14.5 3.5V7.5H18.5M9 12h6M9 15.5h6" /></>,
  stats: <path d="M4 19.5V10M10 19.5V5M16 19.5v-7M21 19.5H3" />,
  settings: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  left: <path d="m14.5 6-6 6 6 6" />,
  right: <path d="m9.5 6 6 6-6 6" />,
  check: <path d="m5.5 12.5 4 4 9-9.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  x: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  drop: <path d="M12 3.5s-5.5 6.3-5.5 10.2a5.5 5.5 0 0 0 11 0C17.5 9.8 12 3.5 12 3.5Z" />,
  poop: <><path d="M7 19.5h10a3 3 0 0 0 .6-5.9 2.8 2.8 0 0 0-1.6-4.6c.4-2.4-1.5-4.5-4-4.5.7 1.4-.3 2.8-1.8 3a2.8 2.8 0 0 0-1.8 5A3 3 0 0 0 7 19.5Z" /></>,
  bowl: <><path d="M3.5 11.5h17a8.5 7 0 0 1-17 0Z" /><path d="M8 8c0-1.5 1-1.5 1-3M12 8c0-1.5 1-1.5 1-3M16 8c0-1.5 1-1.5 1-3" /></>,
  bone: <path d="M8.2 6.4a2.2 2.2 0 1 0-3.1 3.1 2.2 2.2 0 1 0 3.1 3.1l5.3 5.3a2.2 2.2 0 1 0 3.1 3.1 2.2 2.2 0 1 0 3.1-3.1 2.2 2.2 0 1 0-3.1-3.1L11.3 9.5a2.2 2.2 0 1 0-3.1-3.1Z" />,
  walk: <><circle cx="13" cy="4.5" r="1.8" /><path d="m9 21 2.5-6.5L14 17v4M8 11l2.5-4 3.5 1 2.5 3.5M10.5 7l1 7.5" /></>,
  water: <><path d="M5 9.5h14l-1.4 9.2a2 2 0 0 1-2 1.8H8.4a2 2 0 0 1-2-1.8L5 9.5Z" /><path d="M5.5 13c2-1 4 1 6.5 0s4.5 1 6.5 0" /></>,
  scale: <><rect x="3.5" y="4.5" width="17" height="15" rx="3.5" /><path d="M9 9.5a4 4 0 0 1 6 0M12 9.5l1.5-1.5" /></>,
  bell: <><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15l1.5-2Z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></>,
  star: <path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6L12 4Z" />,
  trash: <><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" /></>,
  edit: <><path d="M4.5 19.5 5.5 15 15.8 4.7a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L9 18.5l-4.5 1Z" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  scissors: <><circle cx="6.5" cy="7" r="2.5" /><circle cx="6.5" cy="17" r="2.5" /><path d="M8.6 8.4 19.5 17M8.6 15.6 19.5 7" /></>,
  pill: <><rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-35 12 12)" /><path d="m9.8 8.8 4.4 6.4" /></>,
  brush: <><path d="M14 4.5 19.5 10 11 18.5H5.5V13Z" /><path d="M8 15.5h3M8 12.5l3 3" /></>,
  bath: <><path d="M3.5 12h17v2a5 5 0 0 1-5 5h-7a5 5 0 0 1-5-5v-2Z" /><path d="M6 12V6.5A2 2 0 0 1 10 6" /></>,
  sparkle: <path d="M12 3.5 13.6 10l6.4 2-6.4 2L12 20.5 10.4 14 4 12l6.4-2Z" />,
  camera: <><path d="M4 8.5A2 2 0 0 1 6 6.5h1.8L9.3 4.5h5.4l1.5 2H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" /><circle cx="12" cy="13" r="3.6" /></>,
  paw: <><ellipse cx="6" cy="10.5" rx="1.8" ry="2.3" /><ellipse cx="9.5" cy="6.5" rx="1.9" ry="2.5" /><ellipse cx="14.5" cy="6.5" rx="1.9" ry="2.5" /><ellipse cx="18" cy="10.5" rx="1.8" ry="2.3" /><path d="M12 11.5c-2 0-3.3 2-4.6 4-1.2 1.8-1 4.5 1.6 4.5 1.3 0 1.8-.6 3-.6s1.7.6 3 .6c2.6 0 2.8-2.7 1.6-4.5-1.3-2-2.6-4-4.6-4Z" /></>,
  alert: <><path d="M12 4 21 19.5H3L12 4Z" /><path d="M12 10v4.5M12 17.3v.2" /></>,
  target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" /></>,
  moon: <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z" />,
  sunrise: <><path d="M4 18.5h16M7 18.5a5 5 0 0 1 10 0M12 4v5M9 6.5 12 4l3 2.5M3.5 14l1.5.8M20.5 14l-1.5.8" /></>,
  crate: <><rect x="3.5" y="6" width="17" height="13" rx="2" /><path d="M8 6v13M12 6v13M16 6v13M3.5 19.5h17" /></>,
  flag: <path d="M5.5 21V4M5.5 4.5h11l-2 4 2 4h-11" />,
  people: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0M15.5 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.5a5.5 5.5 0 0 1 3 5" /></>,
  play: <path d="M8 5.5v13l10.5-6.5L8 5.5Z" />,
  grip: <><circle cx="9" cy="6.5" r="1.3" /><circle cx="15" cy="6.5" r="1.3" /><circle cx="9" cy="12" r="1.3" /><circle cx="15" cy="12" r="1.3" /><circle cx="9" cy="17.5" r="1.3" /><circle cx="15" cy="17.5" r="1.3" /></>,
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="2" />,
};
export function Icon({ name, size = 20 }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {P[name]}
    </svg>
  );
}

/* ---------- Bottom sheet ---------- */
// How many sheets are open; the page stays held until the last one closes.
let openSheets = 0;

/** onBack: for a page inside a sheet. Shows a back button where the close button goes. */
export function Sheet({ title, onClose, onBack, children, actions }) {
  const [leaving, setLeaving] = useState(false);
  const close = () => {
    setLeaving(true);
    setTimeout(onClose, 200);
  };
  const ref = useRef(null);
  useEffect(() => {
    const page = document.querySelector('.scroller');
    openSheets++;
    if (page) page.style.overflowY = 'hidden';
    const esc = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', esc);
    return () => {
      if (--openSheets === 0 && page) page.style.overflowY = '';
      window.removeEventListener('keydown', esc);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Swipe the grabber down to close.
  const drag = useRef(null);
  const onStart = (e) => (drag.current = { y: e.touches[0].clientY, dy: 0 });
  const onMove = (e) => {
    if (!drag.current) return;
    drag.current.dy = Math.max(0, e.touches[0].clientY - drag.current.y);
    if (ref.current) ref.current.style.transform = `translateY(${drag.current.dy}px)`;
  };
  const onEnd = () => {
    if (!drag.current) return;
    if (drag.current.dy > 90) close();
    else if (ref.current) ref.current.style.transform = '';
    drag.current = null;
  };
  return createPortal(
    <div className={`sheet-wrap${leaving ? ' leaving' : ''}`} onClick={close}>
      <div className="sheet" ref={ref} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head" onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd}>
          <span className="grab" />
          <button className="icon-btn" onClick={onBack || close} aria-label={onBack ? 'Back' : 'Close'}>
            <Icon name={onBack ? 'left' : 'x'} />
          </button>
          <h2>{title}</h2>
        </div>
        <div className="sheet-body">{typeof children === 'function' ? children(close) : children}</div>
        {actions && <div className="sheet-actions">{typeof actions === 'function' ? actions(close) : actions}</div>}
      </div>
    </div>,
    document.body
  );
}

export function Seg({ value, options, onChange, small }) {
  return (
    <div className={`seg${small ? ' small' : ''}`} role="tablist">
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={value === o.id} className={value === o.id ? 'on' : ''} onClick={() => onChange(o.id)}>
          {o.name}
        </button>
      ))}
    </div>
  );
}

const FOLDS = 'pupplus.folds';
const readFolds = () => {
  try {
    return JSON.parse(localStorage.getItem(FOLDS)) || {};
  } catch {
    return {};
  }
};

/**
 * A section that folds away. Remembers whether it's open on this phone (unless it has no `id`).
 *   summary  short text beside the title; `brief` shows it only while folded
 *   action   a button beside the arrow
 *   card     draws it as a card, with `pill` as its headline number; `mini` for half-width cards
 *   sub      a smaller heading, for a fold inside another one
 */
export function Fold({ id, title, summary, brief, action, children, start = true, card, mini, pill, sub }) {
  const [open, setOpen] = useState(() => (id && readFolds()[id]) ?? start);
  const toggle = () => {
    setOpen(!open);
    if (!id) return;
    try {
      localStorage.setItem(FOLDS, JSON.stringify({ ...readFolds(), [id]: !open }));
    } catch {
      /* private browsing */
    }
  };
  return (
    <section className={`fold${open ? ' open' : ''}${card ? ' card' : ''}${mini ? ' mini' : ''}${sub ? ' sub' : ''}`}>
      <div className={`fold-head${card ? ' card-head' : ''}`}>
        <button className="fold-btn" onClick={toggle} aria-expanded={open}>
          {card ? <h2>{title}</h2> : <b>{title}</b>}
          {pill}
          {summary && !(open && brief) && <small>{summary}</small>}
          <svg className="fold-arrow" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        {action}
      </div>
      {open && <div className="fold-body">{children}</div>}
    </section>
  );
}

export function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Empty({ icon = 'paw', title, children }) {
  return (
    <div className="empty">
      <Icon name={icon} size={28} />
      <b>{title}</b>
      {children && <p>{children}</p>}
    </div>
  );
}

const BACK = [5, 10, 15];

/** Swipe the pop-up down or to either side to send it away. The clock stops while you're touching it. */
function useFlick() {
  const drag = useRef(null);
  const end = (e) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const el = e.currentTarget;
    const away = e.type !== 'pointercancel' && d.axis && Math.abs(d.by) > (Date.now() - d.t < 250 ? 24 : 56);
    el.classList.remove('held');
    if (away) {
      // Carry on the way it was already going.
      el.style.setProperty('--ox', d.axis === 'x' ? `${Math.sign(d.by) * 90}px` : '0px');
      el.style.setProperty('--oy', d.axis === 'x' ? '0px' : '50px');
      dismissToast();
    } else {
      el.style.translate = '';
      resumeToast();
    }
  };
  return {
    onPointerDown: (e) => {
      if (drag.current || !e.isPrimary) return;
      drag.current = { x: e.clientX, y: e.clientY, t: Date.now(), by: 0, axis: null };
      e.currentTarget.classList.add('held');
      e.currentTarget.dataset.moved = '';
      pauseToast();
    },
    onPointerMove: (e) => {
      const d = drag.current;
      if (!d) return;
      const x = e.clientX - d.x;
      const y = e.clientY - d.y;
      if (!d.axis) {
        if (Math.hypot(x, y) < 8) return;
        d.axis = Math.abs(x) > Math.abs(y) ? 'x' : 'y';
        e.currentTarget.dataset.moved = '1';
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      d.by = d.axis === 'x' ? x : y > 0 ? y : 0; // it doesn't go up
      e.currentTarget.style.translate = d.axis === 'x' ? `${d.by}px 0` : `0 ${d.by}px`;
    },
    onPointerUp: end,
    onPointerCancel: end,
    // A swipe that started on a button isn't a tap on it.
    onClickCapture: (e) => {
      if (e.currentTarget.dataset.moved) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
  };
}

export function Toast() {
  const t = useToast();
  const flick = useFlick();
  useVersion();
  if (!t) return null;
  const rec = t.when && get(t.when.id);
  const at = rec && rec[t.when.key];
  // Each tap goes back that much more, so −5 twice is 10 minutes ago.
  const back = (min) => {
    const to = shiftTime(at, -min, t.when.key === 'end' ? rec.start : t.when.key === 'out' ? rec.at : undefined);
    patch(rec.id, { [t.when.key]: to });
    for (const [id, key] of t.when.also || []) if (get(id)) patch(id, { [key]: to });
    holdToast();
  };
  const finish = (run) => () => {
    run();
    dismissToast();
  };
  return (
    <div className={`toast${at ? ' timed' : ''}${t.leaving ? ' leaving' : ''}`} key={t.key} role="status" {...flick}>
      <div className="toast-row">
        <span>{typeof t.text === 'function' ? t.text(rec || {}) : t.text}</span>
        {t.action && (
          <button
            onClick={() => {
              if (t.action.done) {
                t.action.run();
                return updateToast({ text: t.action.done, action: null });
              }
              // Closes first, so an action that logs something else can show its own toast.
              dismissToast();
              t.action.run();
            }}
          >
            {t.action.label}
          </button>
        )}
        {t.undo && <button onClick={finish(t.undo)}>Undo</button>}
        {at && (
          <button className="toast-x" onClick={dismissToast} aria-label="Dismiss">
            <Icon name="x" size={18} />
          </button>
        )}
      </div>
      {at && (
        <div className="toast-row toast-time">
          <b>{clock(at)}</b>
          {BACK.map((m) => (
            <button key={m} onClick={() => back(m)} aria-label={`${m} minutes earlier`}>−{m}</button>
          ))}
        </div>
      )}
      {at && <i className="toast-left" key={t.turn} style={{ animationDuration: `${t.ms}ms` }} aria-hidden="true" />}
    </div>
  );
}

/**
 * When something happened: the time, with buttons to go back 5, 10 or 15 minutes. Tap the time itself
 * for the full date and time picker. `value` is a datetime-local string; '' means not set yet.
 */
export function TimeField({ label, value, onChange, empty = 'Not set' }) {
  const iso = value ? fromLocalInput(value) : null;
  const nowLocal = () => toLocalInput(new Date().toISOString());
  const move = (min) => onChange(toLocalInput(shiftTime(iso || new Date().toISOString(), min)));
  return (
    <div className="field time-field" role="group" aria-label={label}>
      <span className="field-label">{label}</span>
      <div className="tf-now">
        <b>{iso ? clock(iso) : empty}</b>
        {iso && <span>{dayLabel(dayKey(iso))}</span>}
        <Icon name="edit" size={17} />
        <input type="datetime-local" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} aria-label={`${label}: pick a date and time`} />
      </div>
      <div className="tf-steps">
        {BACK.map((m) => (
          <button key={m} type="button" onClick={() => move(-m)} aria-label={`${m} minutes earlier`}>−{m}</button>
        ))}
        <button type="button" onClick={() => move(5)} aria-label="5 minutes later">+5</button>
        <button type="button" onClick={() => onChange(nowLocal())}>Now</button>
      </div>
    </div>
  );
}

/** Who logged it: a small initial dot. */
export function Who({ name }) {
  return (
    <span className="who" title={name}>
      {(name || '?').slice(0, 1).toUpperCase()}
    </span>
  );
}
