import { useEffect, useState } from 'react';
import { Icon, Empty, Seg, Fold } from '../components/ui.jsx';
import { SessionSheet, CommandSheet, MasteryBar, commandWord } from '../components/trainingSheets.jsx';
import BehaviorSection from './BehaviorSection.jsx';
import SocialSection from './SocialSection.jsx';
import FocusSection from './FocusSection.jsx';
import { useKind, useVersion, hasPulled, useSyncStatus } from '../store.js';
import { nameOf } from '../session.js';
import { SETTINGS, commands, mastery, sessions, seedTraining } from '../training.js';
import { dayKey, dayLabel } from '../lib/dates.js';
import { focusFor } from '../focus.js';
import { scrollToTop } from '../lib/scroller.js';

const TABS = [
  { id: 'commands', name: 'Commands' },
  { id: 'social', name: 'Social' },
  { id: 'behavior', name: 'Behavior' },
  { id: 'sessions', name: 'Sessions' },
];
const TAB_KEY = 'pupplus.training.tab';
const savedTab = () => {
  try {
    const t = localStorage.getItem(TAB_KEY);
    return TABS.some((x) => x.id === t) ? t : 'commands';
  } catch {
    return 'commands';
  }
};
const SHOWN = 8;

export default function TrainingView() {
  useVersion();
  useKind('command');
  useKind('session');
  useKind('focus');
  const status = useSyncStatus();
  const [tab, setTab] = useState(savedTab);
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

  const pickTab = (id) => {
    setTab(id);
    scrollToTop();
    try {
      localStorage.setItem(TAB_KEY, id);
    } catch {
      /* private browsing */
    }
  };
  const closeSheet = () => setSheet(null);
  // The button at the top adds whatever the open tab is about.
  const add = { social: ['Item', 'social'], behavior: ['Note', 'behavior'] }[tab] || ['Session', 'session'];

  return (
    <div className="view training">
      <header className="view-head">
        <h1>Training</h1>
        <button className="btn primary small" onClick={() => setSheet({ type: add[1] })}>
          <Icon name="plus" size={16} /> {add[0]}
        </button>
      </header>

      <Seg value={tab} options={TABS} onChange={pickTab} small />

      {tab === 'commands' && (
        <div className="train-tab">
          <FocusSection />
          <Fold
            id="commands"
            title="Commands"
            summary={cmds.length ? `${mastered} of ${cmds.length} mastered` : null}
            action={
              <button className="icon-btn small" onClick={() => setSheet({ type: 'command' })} aria-label="Add a command">
                <Icon name="plus" size={18} />
              </button>
            }
          >
            {cmds.length === 0 ? (
              <Empty icon="target" title="No commands yet">Add the words you use, like “Heel” with a point to your leg.</Empty>
            ) : (
              <ul className="cmd-rows">
                {list.map(({ c, m, f }) => (
                  <li key={c.id}>
                    <button className={`cmd-row${m.level >= 4 ? ' mastered' : ''}`} style={{ '--p': m.overall }} onClick={() => setSheet({ type: 'command', existing: c })}>
                      <span className="cr-word">
                        <b>
                          {c.word}
                          {f && <span className="cmd-flag"><Icon name="flag" size={11} />#{f.rank}</span>}
                        </b>
                        <small className={c.action ? '' : 'dim'}>{c.action || 'Add your action'}</small>
                      </span>
                      <span className="cr-level">
                        <small>
                          <b>{m.level >= 4 ? 'Mastered' : SETTINGS[m.level].name}</b>
                          {m.level < 4 && m.levels[m.level].reps > 0 && ` ${Math.round(m.levels[m.level].rate * 100)}%`}
                        </small>
                        <MasteryBar m={m} compact />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Fold>
        </div>
      )}

      {tab === 'social' && <SocialSection adding={sheet && sheet.type === 'social'} onAdded={closeSheet} />}

      {tab === 'behavior' && <BehaviorSection adding={sheet && sheet.type === 'behavior'} onAdded={closeSheet} />}

      {tab === 'sessions' && (
        <div className="train-tab">
          <Fold id="train-week" title="This week" brief summary={`${thisWeek.length} session${thisWeek.length === 1 ? '' : 's'}, ${weekReps} reps`}>
          <div className="since">
            <div><small>Mastered</small><b>{mastered}/{cmds.length}</b></div>
            <div><small>Sessions</small><b>{thisWeek.length}<span className="unit"> /wk</span></b></div>
            <div><small>Reps</small><b>{weekReps}<span className="unit"> /wk</span></b></div>
          </div>
          </Fold>
          {recent.length === 0 ? (
            <Empty icon="target" title="No sessions yet">Tap Session after you train to log how many he got right.</Empty>
          ) : (
            <Fold id="sessions" title="History" summary={`${recent.length} session${recent.length === 1 ? '' : 's'}`}>
            <ul className="events">
              {(showAll ? recent : recent.slice(0, SHOWN)).map((s) => {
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
            {recent.length > SHOWN && (
              <button className="btn ghost small add-walk" onClick={() => setShowAll(!showAll)}>
                {showAll ? 'Show fewer' : `Show all ${recent.length}`}
              </button>
            )}
            </Fold>
          )}
        </div>
      )}

      {sheet && sheet.type === 'session' && <SessionSheet existing={sheet.existing} onClose={closeSheet} />}
      {sheet && sheet.type === 'command' && <CommandSheet existing={sheet.existing} onClose={closeSheet} />}
    </div>
  );
}
