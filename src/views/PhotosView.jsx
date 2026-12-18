import { useRef, useState } from 'react';
import { Icon, Seg, Empty, Fold } from '../components/ui.jsx';
import { PhotoSheet, PhotoViewer, FirstSheet, FIRST_IDEAS } from '../components/sheets.jsx';
import { useKind } from '../store.js';
import { nameOf } from '../session.js';
import { profile } from '../model.js';
import { badges } from '../streaks.js';
import Timelapse from '../components/Timelapse.jsx';
import { useVersion } from '../store.js';
import { usePhotoUrl } from '../lib/photos.js';
import { dayKey, longDate, shortDate, weekOfLife, daysBetween, addDays, ageLabel } from '../lib/dates.js';

const TABS = [
  { id: 'feed', name: 'Feed' },
  { id: 'weekly', name: 'Weekly' },
  { id: 'firsts', name: 'Firsts' },
  { id: 'badges', name: 'Badges' },
];

export default function PhotosView() {
  const photos = useKind('photo');
  const firsts = useKind('first');
  useKind('profile');
  const [tab, setTab] = useState(() => sessionStorage.getItem('pup.photoTab') || 'feed');
  const [sheet, setSheet] = useState(null);
  const input = useRef(null);
  const pick = (mode) => {
    input.current.dataset.mode = mode;
    input.current.click();
  };
  const go = (t) => {
    setTab(t);
    sessionStorage.setItem('pup.photoTab', t);
  };
  const sorted = [...photos].sort((a, b) => b.at.localeCompare(a.at));
  // The feed, a month at a time.
  const months = [];
  for (const ph of sorted) {
    const key = dayKey(ph.at).slice(0, 7);
    if (!months.length || months[months.length - 1].key !== key) months.push({ key, photos: [] });
    months[months.length - 1].photos.push(ph);
  }

  return (
    <div className="view">
      <header className="view-head">
        <h1>Memories</h1>
        {tab !== 'badges' && (
          <button className="btn primary small" onClick={() => (tab === 'firsts' ? setSheet({ type: 'first' }) : pick(tab))}>
            <Icon name={tab === 'firsts' ? 'plus' : 'camera'} size={16} /> {tab === 'firsts' ? 'First' : 'Photo'}
          </button>
        )}
      </header>
      <Seg value={tab} options={TABS} onChange={go} />
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files && e.target.files[0];
          const mode = e.target.dataset.mode || 'feed';
          e.target.value = '';
          if (f) setSheet({ type: 'new', file: f, mode });
        }}
      />

      {tab === 'feed' &&
        (sorted.length ? (
          months.map((m) => (
            <Fold key={m.key} id={`feed-${m.key}`} title={new Date(`${m.key}-15T12:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })} summary={`${m.photos.length} photo${m.photos.length === 1 ? '' : 's'}`}>
              <div className="photo-feed">
                {m.photos.map((p) => (
                  <FeedPhoto key={p.id} p={p} onOpen={() => setSheet({ type: 'view', photo: p })} />
                ))}
              </div>
            </Fold>
          ))
        ) : (
          <Empty icon="camera" title="No photos yet">Every photo either of you adds shows up here.</Empty>
        ))}

      {tab === 'weekly' && <Weekly photos={photos} onAdd={() => pick('weekly')} onOpen={(p) => setSheet({ type: 'view', photo: p })} />}

      {tab === 'badges' && <Badges />}

      {tab === 'firsts' && <Firsts firsts={firsts} onOpen={(f) => setSheet({ type: 'first', existing: f })} onIdea={(t) => setSheet({ type: 'first', title: t })} />}

      {sheet && sheet.type === 'new' && <PhotoSheet file={sheet.file} mode={sheet.mode} onClose={() => setSheet(null)} />}
      {sheet && sheet.type === 'view' && <PhotoViewer photo={sheet.photo} onClose={() => setSheet(null)} />}
      {sheet && sheet.type === 'first' && <FirstSheet existing={sheet.existing} title={sheet.title} onClose={() => setSheet(null)} />}
    </div>
  );
}

export function Thumb({ path, ratio = 1, className = 'thumb' }) {
  const url = usePhotoUrl(path);
  return <span className={`${className}${url ? '' : ' loading'}`} style={{ aspectRatio: ratio, backgroundImage: url ? `url("${url}")` : undefined }} />;
}

function FeedPhoto({ p, onOpen }) {
  const bday = profile().birthday;
  return (
    <button className="feed-photo" onClick={onOpen}>
      <Thumb path={p.path} ratio={p.w && p.h ? `${p.w}/${p.h}` : '4/5'} className="feed-img" />
      <span className="feed-cap">
        {p.caption && <b>{p.caption}</b>}
        <small>
          {longDate(dayKey(p.at))}
          {bday ? ` · ${ageLabel(bday, dayKey(p.at))}` : ''} · {nameOf(p.by)}
          {p.weekly ? ` · Week ${p.week ?? ''}` : ''}
        </small>
      </span>
    </button>
  );
}

function Weekly({ photos, onAdd, onOpen }) {
  const [playing, setPlaying] = useState(false);
  const p = profile();
  const base = p.birthday || p.homeDate;
  const label = p.birthday ? 'of life' : 'home';
  const weekly = photos.filter((x) => x.weekly).sort((a, b) => (a.week ?? 0) - (b.week ?? 0) || a.at.localeCompare(b.at));
  const thisWeek = base ? Math.floor(daysBetween(base, dayKey()) / 7) : null;
  const haveThisWeek = thisWeek != null && weekly.some((w) => w.week === thisWeek);
  return (
    <>
      {!base && <p className="note">Add his birthday (or the day he came home) in Settings so each weekly photo gets its week number.</p>}
      {!haveThisWeek && (
        <button className="cta" onClick={onAdd}>
          <Icon name="camera" size={22} />
          <span>
            <b>{thisWeek != null ? `Week ${thisWeek} photo` : 'This week’s photo'}</b>
            <small>Same spot, same pose each week, so you can watch him grow</small>
          </span>
        </button>
      )}
      {weekly.length >= 2 && (
        <button className="cta play" onClick={() => setPlaying(true)}>
          <Icon name="play" size={22} />
          <span>
            <b>Play his growth timelapse</b>
            <small>{weekly.length} weeks · save it as a video to share</small>
          </span>
        </button>
      )}
      {playing && <Timelapse photos={weekly} onClose={() => setPlaying(false)} />}
      {weekly.length ? (
        <Fold id="weekly" title="Week by week" summary={`${weekly.length} photo${weekly.length === 1 ? '' : 's'}`}>
        <div className="weekly-grid">
          {weekly.map((w) => (
            <button key={w.id} className="weekly" onClick={() => onOpen(w)}>
              <Thumb path={w.path} ratio="1" />
              <span>
                <b>Week {w.week ?? '?'}</b>
                <small>{shortDate(dayKey(w.at))}</small>
              </span>
            </button>
          ))}
        </div>
        </Fold>
      ) : (
        <Empty icon="camera" title="No weekly photos yet">{`Week numbers count ${label === 'of life' ? 'from his birthday' : 'from the day he came home'}.`}</Empty>
      )}
      {base && thisWeek != null && <p className="muted small center">Week {thisWeek} {label} · next week starts {shortDate(addDays(base, (thisWeek + 1) * 7))}</p>}
    </>
  );
}

function Firsts({ firsts, onOpen, onIdea }) {
  const sorted = [...firsts].sort((a, b) => b.date.localeCompare(a.date));
  const done = new Set(firsts.map((f) => f.title.toLowerCase()));
  const ideas = FIRST_IDEAS.filter((t) => !done.has(t.toLowerCase()));
  const bday = profile().birthday;
  return (
    <>
      {sorted.length ? (
        <Fold id="firsts" title="His firsts" summary={String(sorted.length)}>
        <ol className="firsts">
          {sorted.map((f) => (
            <li key={f.id}>
              <button onClick={() => onOpen(f)}>
                {f.photoPath ? <Thumb path={f.photoPath} className="first-thumb" /> : <span className="first-dot"><Icon name="flag" size={16} /></span>}
                <span>
                  <b>{f.title}</b>
                  <small>
                    {longDate(f.date)}
                    {bday ? ` · ${ageLabel(bday, f.date)}` : ''}
                  </small>
                  {f.note && <p>{f.note}</p>}
                </span>
              </button>
            </li>
          ))}
        </ol>
        </Fold>
      ) : (
        <Empty icon="flag" title="No firsts yet">Tap an idea below or add your own.</Empty>
      )}
      {ideas.length > 0 && (
        <Fold id="first-ideas" title="Ideas" summary={`${ideas.length} to go`}>
          <div className="chips">
            {ideas.map((t) => (
              <button key={t} className="chip" onClick={() => onIdea(t)}>
                <Icon name="plus" size={14} /> {t}
              </button>
            ))}
          </div>
        </Fold>
      )}
    </>
  );
}

// weekOfLife kept for other screens.
export { weekOfLife };

function Badges() {
  useVersion();
  const all = badges();
  const earned = all.filter((b) => b.earned).sort((a, b) => b.earned.localeCompare(a.earned));
  const locked = all.filter((b) => !b.earned).sort((a, b) => b.have / b.need - a.have / a.need);
  const grid = (list) => (
    <div className="badge-grid">
      {list.map((b) => (
        <div key={b.key} className={`badge ${b.earned ? 'earned' : 'locked'}`}>
          <span className="b-emo">{b.emoji}</span>
          <b>{b.name}</b>
          {b.earned ? (
            <small>{shortDate(dayKey(b.earned))}</small>
          ) : (
            <>
              <span className="b-bar"><span style={{ width: `${(b.have / b.need) * 100}%` }} /></span>
              <small>{b.need > 1 ? `${b.have}/${b.need} · ` : ''}{b.how}</small>
            </>
          )}
        </div>
      ))}
    </div>
  );
  return (
    <>
      {earned.length > 0 && <Fold id="badges-earned" title="Earned" summary={`${earned.length} of ${all.length}`}>{grid(earned)}</Fold>}
      {locked.length > 0 && <Fold id="badges-locked" title="Still to earn" summary={String(locked.length)}>{grid(locked)}</Fold>}
    </>
  );
}
