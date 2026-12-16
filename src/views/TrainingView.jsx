import { useEffect, useState } from 'react';
import { Icon, Empty } from '../components/ui.jsx';
import { SessionSheet, CommandSheet, MasteryBar, commandWord } from '../components/trainingSheets.jsx';
import BehaviorSection from './BehaviorSection.jsx';
import SocialSection from './SocialSection.jsx';
import FocusSection from './FocusSection.jsx';
import { useKind, useVersion, hasPulled, useSyncStatus } from '../store.js';
import { nameOf } from '../session.js';
import { SETTINGS, commands, mastery, sessions, seedTraining } from '../training.js';
import { dayKey, dayLabel, clock } from '../lib/dates.js';
import { focusFor } from '../focus.js';

export default function TrainingView() {
  useVersion();
  useKind('command');
  useKind('session');
  useKind('focus');
  const status = useSyncStatus();
  const [sheet, setSheet] = useState(null);
  const [showAll, setShowAll] = useState(false);

  // Starter commands, once both phones agree there's nothing yet.
  useEffect(() => {
    if (hasPulled()) seedTraining();
  }, [status]);

  const cmds = commands();
  const list = cmds.map((c) => ({ c, m: mastery(c.id), f: focusFor(c.id) })).sort((a, b) => (a.f ? a.f.rank : 9) - (b.f ? b.f.rank : 9));
  const mastered = list.filter((x) => x.m.level >= 4).length;
  const recent = sessions();
  const weekAgo = Date.now() - 7 * 86400000;
  const thisWeek = recent.filter((s) => new Date(s.at).getTime() >= weekAgo);
  const weekReps = thisWeek.reduce((a, s) => a + (s.results || []).reduce((b, r) => b + r.tries, 0), 0);

  return (
    <div className="view">
      <header className="view-head">
        <h1>Training</h1>
        <button className="btn primary small" onClick={() => setSheet({ type: 'session' })}>
          <Icon name="plus" size={16} /> Session
        </button>
      </header>

      {cmds.length > 0 && (
        <div className="since">
          <div><small>Mastered</small><b>{mastered}/{cmds.length}</b></div>
          <div><small>Sessions</small><b>{thisWeek.length}<span className="unit"> /wk</span></b></div>
          <div><small>Reps</small><b>{weekReps}<span className="unit"> /wk</span></b></div>
        </div>
      )}

      <FocusSection />

      <h3 className="sub-head">Commands</h3>
      {cmds.length === 0 ? (
        <Empty icon="target" title="No commands yet">Add the words you use, like “Heel” with a point to your leg.</Empty>
      ) : (
        <ul className="cmd-list">
          {list.map(({ c, m, f }) => (
            <li key={c.id}>
              <button className={`cmd${m.level >= 4 ? ' mastered' : ''}${f ? ' focused' : ''}`} style={{ '--p': m.overall, '--pct': Math.round(m.overall * 100) }} onClick={() => setSheet({ type: 'command', existing: c })}>
                <div className="cmd-top">
                  <span className="cmd-word">
                    <b>
                      {c.word}
                      {f && <span className="cmd-flag"><Icon name="flag" size={11} />#{f.rank}</span>}
                    </b>
                    {c.action ? <small>{c.action}</small> : <small className="dim">Add your action</small>}
                  </span>
                  <span className="cmd-level">
                    <b>{m.level >= 4 ? 'Mastered' : SETTINGS[m.level].name}</b>
                    <small>
                      {m.level >= 4
                        ? 'All 4 levels'
                        : m.levels[m.level].reps
                          ? `${Math.round(m.levels[m.level].rate * 100)}% · ${m.levels[m.level].reps} reps`
                          : `Level ${m.level + 1} of 4`}
                    </small>
                  </span>
                </div>
                <MasteryBar m={m} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button className="btn ghost small add-walk" onClick={() => setSheet({ type: 'command' })}>
        <Icon name="plus" size={16} /> Add a command
      </button>

      {recent.length > 0 && (
        <section>
          <h3 className="sub-head">Sessions</h3>
          <ul className="events">
            {(showAll ? recent : recent.slice(0, 5)).map((s) => {
              const hit = (s.results || []).reduce((a, r) => a + r.hit, 0);
              const tries = (s.results || []).reduce((a, r) => a + r.tries, 0);
              return (
                <li key={s.id}>
                  <button className="event ev-session" onClick={() => setSheet({ type: 'session', existing: s })}>
                    <span className="ev-icon"><Icon name="target" size={18} /></span>
                    <span className="ev-text">
                      <b>{dayLabel(dayKey(s.at))} · {SETTINGS[s.setting || 0].name}</b>
                      <small>{(s.results || []).map((r) => `${commandWord(r.commandId)} ${r.hit}/${r.tries}`).join(', ')}</small>
                    </span>
                    <span className="ev-time">{tries ? Math.round((hit / tries) * 100) : 0}%</span>
                    <span className="who">{nameOf(s.by).slice(0, 1).toUpperCase()}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {recent.length > 5 && (
            <button className="btn ghost small add-walk" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Show fewer' : `Show all ${recent.length}`}
            </button>
          )}
          {recent[0] && <p className="muted small">Last session {dayLabel(dayKey(recent[0].at)).toLowerCase()} at {clock(recent[0].at)}</p>}
        </section>
      )}

      <SocialSection />

      <BehaviorSection />

      {sheet && sheet.type === 'session' && <SessionSheet existing={sheet.existing} onClose={() => setSheet(null)} />}
      {sheet && sheet.type === 'command' && <CommandSheet existing={sheet.existing} onClose={() => setSheet(null)} />}
    </div>
  );
}
