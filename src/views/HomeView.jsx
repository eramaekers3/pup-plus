import { Fragment, useRef, useState } from 'react';
import { Icon, useNow, Who, Empty } from '../components/ui.jsx';
import { EventSheet, WeightSheet, BehaviorSheet, PhotoSheet, AddWalkSheet, BadSheet, CrateSheet } from '../components/sheets.jsx';
import { useKind, useVersion, get } from '../store.js';
import { ReactButton, ReactPicker } from '../components/Reactions.jsx';
import { heart } from '../reactions.js';
import { accidentStreak, crateStreak } from '../streaks.js';
import { nameOf } from '../session.js';
import {
  logPotty, logMeal, logWater, crateLabel, whineLabel, inCrate, endCrate, setCrateAway, startWalk, endWalk, activeWalk, asleep, startSleep, endSleep, nextMeal, mealPlan, mealsOn, eventsOn, lastOf,
  behaviorName,
} from '../model.js';
import { pottyPlan, reasonWords } from '../potty.js';
import TodayHero, { PottyButtons } from '../components/TodayHero.jsx';
import HomeTiles from '../components/HomeTiles.jsx';
import { useSkin, useThemePrefs } from '../lib/theme.js';
import { buttonSpan, orderedParts } from '../lib/homeLayout.js';
import { dayKey, addDays, dayLabel, clock, ago, hhmmLabel, dur, toMin } from '../lib/dates.js';

// How much of the day's list shows before "Show more".
const SHOWN = 5;

export default function HomeView() {
  useVersion();
  const now = useNow(15000);
  const [day, pickDay] = useState(dayKey());
  const [all, setAll] = useState(false);
  const feedRef = useRef(null);
  const setDay = (d) => {
    pickDay(d);
    setAll(false);
  };
  const [sheet, setSheet] = useState(null);
  const photoInput = useRef(null);
  const skin = useSkin();
  const prefs = useThemePrefs();
  const hidden = prefs.hidden || {};
  const off = prefs.buttonsOff || {};
  const span = (id) => ({ gridColumn: `span ${buttonSpan(id, off)}` });
  useKind('walk');
  useKind('sleep');
  useKind('crate');

  const walk = activeWalk();
  const crated = inCrate();
  const crateTap = () => (crated ? endCrate(crated) : setSheet({ type: 'crate' }));
  const nap = asleep();
  const lastSleep = lastOf('sleep', (x) => x.end);
  const next = nextMeal();
  const lastPee = lastOf('potty', (r) => r.pee);
  const lastMeal = lastOf('meal');
  const lastWalk = lastOf('walk', (w) => w.end);
  const pp = pottyPlan(now);
  const gap = pp && pp.gapFrom !== 'default' ? pp.gap : null;
  const plan = mealPlan();
  const fedToday = mealsOn(dayKey());
  const events = eventsOn(day);
  const isToday = day === dayKey();
  // Never a button for just one more.
  const more = events.length > SHOWN + 1 ? events.length - SHOWN : 0;
  const toggleAll = () => {
    setAll(!all);
    // Back to the top of the list, so folding it doesn't leave you somewhere else on the page.
    if (all && feedRef.current.getBoundingClientRect().top < 0) feedRef.current.scrollIntoView({ block: 'start' });
  };

  const mealState = (m) => {
    const fed = fedToday.find((f) => f.mealId === m.id);
    return { m, fed, late: !fed && toMin(m.time) < new Date(now).getHours() * 60 + new Date(now).getMinutes() };
  };
  const since = (r, key = 'at') => (r ? ago(now - new Date(r[key]).getTime(), true) : '—');
  const nextPotty = pp && (gap || pp.reason !== 'gap') ? pp.due : null;
  const why = pp ? reasonWords(pp.reason) : '';

  const hint = (gap || nextPotty) && (
    <p className="hint-line">
      <Icon name="clock" size={16} /> {gap ? `Usually goes every ${dur(gap)}` : ''}
      {nextPotty && nextPotty > now - 60 * 60000 ? <>{gap ? ' · next' : 'Next'} around <b>{clock(nextPotty.toISOString())}</b>{why ? ` ${why}` : ''}</> : null}
    </p>
  );
  const took = (r) => ago(now - new Date(r.start).getTime());
  const tiles = skin && (
    <>
      {hidden.since && <PottyButtons off={off} onLog={logPotty} />}
      <HomeTiles
        off={off}
        meals={{
          since: lastMeal ? `${since(lastMeal)} ago` : 'None yet',
          plan: hidden.meals ? plan.filter((m) => next && m.id === next.id).map(mealState) : plan.map(mealState),
          nextId: next && next.id,
          onLog: (mealId) => logMeal(mealId ? { mealId } : {}),
          onOpen: (r) => setSheet({ type: 'event', ev: { kind: 'meal', r } }),
        }}
        walk={
          walk
            ? { on: true, icon: 'stop', label: 'On a walk', value: took(walk), sub: `Tap to end · ${nameOf(walk.by)}`, onTap: () => endWalk(walk) }
            : { icon: 'walk', label: 'Walk', value: lastWalk ? `${since(lastWalk, 'end')} ago` : 'None yet', sub: 'Tap to start', onTap: startWalk }
        }
        sleep={
          nap
            ? { on: true, icon: 'sunrise', label: 'Asleep', value: took(nap), sub: 'Tap when he’s up', onTap: () => endSleep(nap) }
            : { icon: 'moon', label: lastSleep ? 'Awake' : 'Sleep', value: lastSleep ? since(lastSleep, 'end') : 'None yet', sub: 'Tap when he sleeps', onTap: () => startSleep() }
        }
        small={[
          { id: 'crate', name: crated ? 'Out' : 'Crate', icon: crated ? 'stop' : 'crate', on: !!crated, onTap: crateTap },
          { id: 'water', name: 'Water', icon: 'water', onTap: () => logWater() },
          { id: 'photo', name: 'Photo', icon: 'camera', onTap: () => photoInput.current.click() },
          { id: 'bad', name: 'Bad', icon: 'alert', onTap: () => setSheet({ type: 'bad' }) },
        ].filter((b) => !off[b.id])}
      />
    </>
  );
  // The Today page's parts. Their order, and which ones show, is up to each person.
  const parts = {
    since: skin ? (
      <TodayHero skin={skin} now={now} last={lastPee} gap={gap} next={nextPotty} why={why}>
        {!hidden.buttons && <PottyButtons off={off} onLog={logPotty} />}
      </TodayHero>
    ) : (
      <div className="since four">
        <div><small>Pee</small><b>{since(lastPee)}</b></div>
        <div><small>Meal</small><b>{since(lastMeal)}</b></div>
        <div><small>Walk</small><b>{walk ? 'now' : since(lastWalk, 'end')}</b></div>
        <div className={nap ? 'zz' : ''}><small>{nap ? 'Asleep' : 'Awake'}</small><b>{nap ? ago(now - new Date(nap.start).getTime(), true) : since(lastSleep, 'end')}</b></div>
      </div>
    ),
    streaks: <Streaks />,
    buttons: tiles || (
      <>
        <section className="quick">
          {!off.pee && (
            <button className="q q-pee" style={span('pee')} onClick={() => logPotty({ pee: true })}>
              <Icon name="drop" size={26} />
              <span>Pee</span>
            </button>
          )}
          {!off.poop && (
            <button className="q q-poop" style={span('poop')} onClick={() => logPotty({ poop: true })}>
              <Icon name="poop" size={26} />
              <span>Poop</span>
            </button>
          )}
          {!off.both && (
            <button className="q q-both" style={span('both')} onClick={() => logPotty({ pee: true, poop: true })}>
              <span className="duo"><Icon name="drop" size={20} /><Icon name="poop" size={20} /></span>
              <span>Both</span>
            </button>
          )}
          {!off.meal && (
            <button className="q q-meal" style={span('meal')} onClick={() => logMeal()}>
              <Icon name="bowl" size={26} />
              <span>{next ? next.label : 'Meal'}</span>
            </button>
          )}
          {!off.walk && (
            <button className={`q q-walk${walk ? ' on' : ''}`} style={span('walk')} onClick={() => (walk ? endWalk(walk) : startWalk())}>
              <Icon name={walk ? 'stop' : 'walk'} size={26} />
              <span>{walk ? 'End walk' : 'Walk'}</span>
            </button>
          )}
          {!off.sleep && (
            <button className={`q q-sleep${nap ? ' on' : ''}`} style={span('sleep')} onClick={() => (nap ? endSleep(nap) : startSleep())}>
              <Icon name={nap ? 'sunrise' : 'moon'} size={26} />
              <span>{nap ? 'Woke up' : 'Sleep'}</span>
            </button>
          )}
          {!off.crate && (
            <button className={`q sm q-crate${crated ? ' on' : ''}`} style={span('crate')} onClick={crateTap}>
              <Icon name={crated ? 'stop' : 'crate'} size={24} />
              <span>{crated ? 'Out' : 'Crate'}</span>
            </button>
          )}
          {!off.water && (
            <button className="q sm q-water" style={span('water')} onClick={() => logWater()}>
              <Icon name="water" size={24} />
              <span>Water</span>
            </button>
          )}
          {!off.photo && (
            <button className="q sm q-photo" style={span('photo')} onClick={() => photoInput.current.click()}>
              <Icon name="camera" size={24} />
              <span>Photo</span>
            </button>
          )}
          {!off.bad && (
            <button className="q sm q-bad" style={span('bad')} onClick={() => setSheet({ type: 'bad' })}>
              <Icon name="alert" size={24} />
              <span>Bad</span>
            </button>
          )}
        </section>
        {hint}
      </>
    ),
    // Mist and Glow show the meals on the meal tile, unless that's turned off.
    meals: plan.length > 0 && (!skin || hidden.buttons || off.meal) && (
      <section className="meals-today">
        {plan.map((m) => {
          const fed = fedToday.find((f) => f.mealId === m.id);
          const late = !fed && toMin(m.time) < new Date(now).getHours() * 60 + new Date(now).getMinutes();
          return (
            <button key={m.id} className={`meal-chip${fed ? ' fed' : ''}${late ? ' late' : ''}`} onClick={() => (fed ? setSheet({ type: 'event', ev: { kind: 'meal', r: fed } }) : logMeal({ mealId: m.id }))}>
              <span className="tick">{fed ? <Icon name="check" size={14} /> : null}</span>
              <span>
                <b>{m.label}</b>
                <small>{fed ? `${clock(fed.at)} · ${nameOf(fed.by)}` : hhmmLabel(m.time) + (m.amount ? ` · ${m.amount}` : '')}</small>
              </span>
            </button>
          );
        })}
      </section>
    ),
    feed: (
      <section className="feed" ref={feedRef}>
        <div className="feed-head">
          <button className="icon-btn" onClick={() => setDay(addDays(day, -1))} aria-label="Previous day">
            <Icon name="left" />
          </button>
          <h2 onClick={() => setDay(dayKey())}>{dayLabel(day)}</h2>
          <button className="icon-btn" disabled={isToday} onClick={() => setDay(addDays(day, 1))} aria-label="Next day">
            <Icon name="right" />
          </button>
        </div>
        <DaySummary events={events} />
        {events.length === 0 ? (
          <Empty title={isToday ? 'Nothing logged yet today' : 'Nothing logged'}>{isToday ? 'Tap a button above. Your wife’s phone updates right away.' : null}</Empty>
        ) : (
          <ul className="events">
            {(more && !all ? events.slice(0, SHOWN) : events).map((ev) => (
              <EventRow key={ev.r.id} ev={ev} onOpen={() => openEvent(ev, setSheet)} />
            ))}
          </ul>
        )}
        {more > 0 && (
          <button className={`show-more${all ? ' open' : ''}`} onClick={toggleAll} aria-expanded={all}>
            {all ? 'Show less' : `Show ${more} more`}
            <svg className="fold-arrow" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        )}
        <div className="add-row">
          <button className="btn ghost small" onClick={() => setSheet({ type: 'addwalk' })}>
            <Icon name="plus" size={16} /> Missed walk
          </button>
          <button className="btn ghost small" onClick={() => setSheet({ type: 'addsleep' })}>
            <Icon name="plus" size={16} /> Missed sleep
          </button>
        </div>
      </section>
    ),
  };

  return (
    <div className="view">
      {walk && !(skin && !hidden.buttons && !off.walk) && (
        <div className="walk-banner">
          <span className="pulse" />
          <div>
            <b>On a walk · {ago(now - new Date(walk.start).getTime())}</b>
            <small>Started {clock(walk.start)} by {nameOf(walk.by)}</small>
          </div>
          <button className="btn primary small" onClick={() => endWalk(walk)}>
            <Icon name="stop" size={16} /> End
          </button>
        </div>
      )}

      {nap && !(skin && !hidden.buttons && !off.sleep) && (
        <div className="walk-banner sleep-banner">
          <Icon name="moon" size={20} />
          <div>
            <b>Asleep · {ago(now - new Date(nap.start).getTime())}</b>
            <small>Since {clock(nap.start)}{nap.where === 'crate' ? ' in the crate' : ''} · {nameOf(nap.by)}</small>
          </div>
          <button className="btn primary small" onClick={() => endSleep(nap)}>
            <Icon name="sunrise" size={16} /> Woke up
          </button>
        </div>
      )}

      {crated && (
        <div className="walk-banner crate-banner">
          <Icon name="crate" size={20} />
          <div onClick={() => setSheet({ type: 'event', ev: { kind: 'crate', r: crated } })}>
            <b>In the crate · {ago(now - new Date(crated.at).getTime())}</b>
            <small>Since {clock(crated.at)} · {crated.away ? 'nobody home' : 'you’re home'} · {nameOf(crated.by)}</small>
          </div>
          <button className="btn ghost small" onClick={() => setCrateAway(crated, !crated.away)}>
            {crated.away ? 'We’re back' : 'We left'}
          </button>
          <button className="btn primary small" onClick={() => endCrate(crated)}>
            <Icon name="stop" size={16} /> Out
          </button>
        </div>
      )}

      {orderedParts(prefs.order, skin)
        .filter((p) => !hidden[p.id])
        .map((p) => <Fragment key={p.id}>{parts[p.id]}</Fragment>)}
      <input
        ref={photoInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files && e.target.files[0];
          e.target.value = '';
          if (f) setSheet({ type: 'photo', file: f });
        }}
      />

      {sheet && sheet.type === 'event' && <EventSheet ev={sheet.ev} onClose={() => setSheet(null)} />}
      {sheet && sheet.type === 'weight' && <WeightSheet existing={sheet.existing} onClose={() => setSheet(null)} />}
      {sheet && sheet.type === 'behavior' && <BehaviorSheet existing={sheet.existing} onClose={() => setSheet(null)} />}
      {sheet && sheet.type === 'photo' && <PhotoSheet file={sheet.file} onClose={() => setSheet(null)} />}
      {sheet && sheet.type === 'crate' && <CrateSheet onClose={() => setSheet(null)} />}
      {sheet && sheet.type === 'bad' && <BadSheet onClose={() => setSheet(null)} onDetails={(rec) => setSheet({ type: 'behavior', existing: get(rec.id) || rec })} />}
      {sheet && sheet.type === 'addwalk' && <AddWalkSheet onClose={() => setSheet(null)} />}
      {sheet && sheet.type === 'addsleep' && <AddWalkSheet kind="sleep" onClose={() => setSheet(null)} />}
    </div>
  );
}

function openEvent(ev, setSheet) {
  if (ev.kind === 'weight') return setSheet({ type: 'weight', existing: ev.r });
  if (ev.kind === 'behavior') return setSheet({ type: 'behavior', existing: ev.r });
  if (ev.kind === 'photo' || ev.kind === 'first') return (location.hash = '#photos');
  if (ev.kind === 'session') return (location.hash = '#training');
  setSheet({ type: 'event', ev });
}

function DaySummary({ events }) {
  const n = (k, f = () => true) => events.filter((e) => e.kind === k && f(e.r)).length;
  const pee = n('potty', (r) => r.pee && !r.inside);
  const poop = n('potty', (r) => r.poop && !r.inside);
  const acc = n('potty', (r) => r.inside);
  const bad = n('behavior', (r) => r.type !== 'good');
  const sig = n('potty', (r) => r.signaled);
  const sleepMin = events.filter((e) => e.kind === 'sleep').reduce((a, e) => a + ((e.r.end ? new Date(e.r.end) : new Date()) - new Date(e.r.start)) / 60000, 0);
  const walkMin = events.filter((e) => e.kind === 'walk' && e.r.end).reduce((a, e) => a + (new Date(e.r.end) - new Date(e.r.start)) / 60000, 0);
  if (!events.length) return null;
  return (
    <div className="day-sum">
      <span><Icon name="drop" size={14} /> {pee}</span>
      <span><Icon name="poop" size={14} /> {poop}</span>
      {sig > 0 && <span><Icon name="bell" size={14} /> {sig} signaled</span>}
      {acc > 0 && <span className="bad-text"><Icon name="alert" size={14} /> {acc} inside</span>}
      {bad > 0 && <span className="bad-text"><Icon name="notes" size={14} /> {bad} rough</span>}
      <span><Icon name="bowl" size={14} /> {n('meal')}</span>
      {walkMin > 0 && <span><Icon name="walk" size={14} /> {Math.round(walkMin)} min</span>}
      {sleepMin > 0 && <span><Icon name="moon" size={14} /> {dur(sleepMin)}</span>}
      {n('crate') > 0 && <span><Icon name="crate" size={14} /> {n('crate')}</span>}
      {n('treat') > 0 && <span><Icon name="bone" size={14} /> {n('treat')}</span>}
    </div>
  );
}

function EventRow({ ev, onOpen }) {
  const [picking, setPicking] = useState(false);
  const [burst, setBurst] = useState(null);
  const tapRef = useRef(null);
  const { kind, r, at } = ev;
  let icon = 'paw';
  let text = '';
  let sub = '';
  if (kind === 'potty') {
    icon = r.poop && !r.pee ? 'poop' : 'drop';
    text = r.pee && r.poop ? 'Pee + poop' : r.pee ? 'Pee' : 'Poop';
    if (r.inside) {
      icon = 'alert';
      text = `Accident · ${text.toLowerCase()} inside`;
    }
    if (r.signaled) sub = 'Signaled';
  } else if (kind === 'meal') {
    icon = 'bowl';
    const m = r.mealId && get(r.mealId);
    text = m ? m.label : 'Meal';
    sub = r.amount || '';
  } else if (kind === 'treat') {
    icon = 'bone';
    text = 'Treat';
  } else if (kind === 'water') {
    icon = 'water';
    text = 'Water refilled';
  } else if (kind === 'crate') {
    icon = 'crate';
    text = crateLabel(r);
    sub = r.timed
      ? [`${clock(r.at)}${r.out ? `–${clock(r.out)}` : ''}`, r.away ? 'we left' : 'home', r.whine ? whineLabel(r.whine).toLowerCase() : ''].filter(Boolean).join(' · ')
      : whineLabel(r.whine);
  } else if (kind === 'sleep') {
    icon = 'moon';
    text = r.end ? `Slept ${dur((new Date(r.end) - new Date(r.start)) / 60000)}` : 'Sleeping';
    sub = `${r.end ? `${clock(r.start)}–${clock(r.end)}` : `since ${clock(r.start)}`}${r.where === 'crate' ? ' · crate' : r.where === 'bed' ? ' · bed' : ''}`;
  } else if (kind === 'walk') {
    icon = 'walk';
    text = r.end ? `Walk · ${Math.round((new Date(r.end) - new Date(r.start)) / 60000)} min` : 'Walk in progress';
  } else if (kind === 'carelog') {
    icon = 'care';
    text = (get(r.itemId) || {}).name || 'Care';
  } else if (kind === 'weight') {
    icon = 'scale';
    text = `${r.lbs} lb`;
  } else if (kind === 'behavior') {
    icon = r.type === 'good' ? 'star' : 'alert';
    text = behaviorName(r.type);
  } else if (kind === 'photo') {
    icon = 'camera';
    text = r.weekly ? `Week ${r.week ?? ''} photo` : 'Photo';
    sub = r.caption || '';
  } else if (kind === 'session') {
    icon = 'target';
    const hit = (r.results || []).reduce((a, x) => a + x.hit, 0);
    const tries = (r.results || []).reduce((a, x) => a + x.tries, 0);
    text = `Training · ${hit}/${tries}`;
    sub = (r.results || []).map((x) => (get(x.commandId) || {}).word).filter(Boolean).join(', ');
  } else if (kind === 'first') {
    icon = 'flag';
    text = r.title;
  }
  if (r.note) sub = sub ? `${sub} · ${r.note}` : r.note;
  // One tap opens it; a quick double tap adds your top reaction.
  const onTap = () => {
    if (tapRef.current) {
      clearTimeout(tapRef.current);
      tapRef.current = null;
      setBurst({ t: Date.now(), e: heart(r, text) });
      return;
    }
    tapRef.current = setTimeout(() => {
      tapRef.current = null;
      onOpen();
    }, 250);
  };
  return (
    <li className="event-item">
      <div className="event-line">
      <button className={`event ev-${kind}${r.signaled ? ' signaled' : ''}${r.inside || (kind === 'behavior' && r.type !== 'good') ? ' bad' : ''}`} onClick={onTap}>
        {burst && <span key={burst.t} className="heart-burst" aria-hidden="true">{burst.e}</span>}
        <span className="ev-icon"><Icon name={icon} size={18} /></span>
        <span className="ev-text">
          <b>{text}</b>
          {sub && <small>{sub}</small>}
        </span>
        <span className="ev-time">{kind === 'weight' || kind === 'first' ? '' : clock(at)}</span>
        <Who name={nameOf(r.by)} />
      </button>
      <ReactButton target={r} label={text} on={picking} onClick={() => setPicking(!picking)} />
      </div>
      {picking && <ReactPicker target={r} label={text} onDone={() => setPicking(false)} />}
    </li>
  );
}

function Streaks() {
  const skin = useSkin();
  useKind('crate');
  const acc = accidentStreak();
  const crate = crateStreak();
  const pills = [];
  if (acc.current >= 1) pills.push({ k: 'acc', n: acc.current, what: `day${acc.current === 1 ? '' : 's'} accident-free`, e: acc.current >= 7 ? '🔥' : '🌱', t: `${acc.current} day${acc.current === 1 ? '' : 's'} accident-free`, best: acc.best > acc.current ? acc.best : 0 });
  if (crate.current >= 2) pills.push({ k: 'crate', n: crate.current, what: 'easy crates in a row', e: '📦', t: `${crate.current} easy crates in a row`, best: crate.best > crate.current ? crate.best : 0 });
  if (!pills.length) return null;
  if (skin)
    return (
      <div className="streak-tiles">
        {pills.map((p) => (
          <div key={p.k} className={`s-${p.k}`}>
            <b>{p.n}</b>
            <span>{p.what}</span>
            {p.best ? <small>best {p.best}</small> : <small>your best yet</small>}
          </div>
        ))}
      </div>
    );
  return (
    <div className="streaks">
      {pills.map((p) => (
        <span key={p.k} className={`streak s-${p.k}`}>
          <span className="flame">{p.e}</span>
          <b>{p.t}</b>
          {p.best ? <small>best {p.best}</small> : null}
        </span>
      ))}
    </div>
  );
}
