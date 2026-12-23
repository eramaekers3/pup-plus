import { useEffect, useRef, useState } from 'react';
import { Sheet, Field, Icon } from './ui.jsx';
import { put, useKind, useSyncStatus } from '../store.js';
import { useSession, renamePup, setMyName, signOut } from '../session.js';
import { profile, saveProfile, removeWithUndo } from '../model.js';
import { useThemePrefs } from '../lib/theme.js';
import { lookById } from '../lib/looks.js';
import CustomizePage from './CustomizeSheet.jsx';
import { enablePush, disablePush, currentSubscription, pushSupported, isStandalone } from '../lib/push.js';
import { uploadPhoto } from '../lib/photos.js';
import { Thumb } from '../views/PhotosView.jsx';
import { hhmmLabel, ageLabel, toMin } from '../lib/dates.js';
import { toast } from './toast.js';

export default function SettingsSheet({ onClose }) {
  const s = useSession();
  useKind('profile');
  const p = profile();
  const [pup, setPup] = useState(s.household.name);
  const meRow = s.members.find((m) => m.user_id === s.user.id) || {};
  const [me, setMe] = useState(meRow.display_name || '');
  const [birthday, setBirthday] = useState(p.birthday || '');
  const [homeDate, setHomeDate] = useState(p.homeDate || '');
  const [breed, setBreed] = useState(p.breed || 'Bernedoodle');
  const [vet, setVet] = useState(p.vet || '');
  const [food, setFood] = useState(p.food || '');
  const theme = useThemePrefs();
  const status = useSyncStatus();
  const avatarInput = useRef(null);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(null);
  const top = useRef(null);
  const go = (id) => {
    setPage(id);
    const body = top.current && top.current.closest('.sheet-body');
    if (body) body.scrollTop = 0;
  };

  // What the fields held when they were last saved. Only what you changed is sent, so an edit made
  // on the other phone meanwhile isn't undone.
  const saved = useRef({ birthday, homeDate, breed, vet, food, pup, me });
  const saveAll = async () => {
    const now = { birthday, homeDate, breed: breed.trim(), vet: vet.trim(), food: food.trim(), pup: pup.trim(), me: me.trim() };
    const was = saved.current;
    saved.current = now;
    const changed = ['birthday', 'homeDate', 'breed', 'vet', 'food'].filter((k) => now[k] !== was[k]);
    if (changed.length) saveProfile(Object.fromEntries(changed.map((k) => [k, k === 'birthday' || k === 'homeDate' ? now[k] || undefined : now[k]])));
    try {
      if (now.pup && now.pup !== was.pup) await renamePup(now.pup);
      if (now.me !== was.me) await setMyName(now.me);
    } catch (e) {
      saved.current = { ...now, pup: was.pup, me: was.me };
      toast(e.message);
    }
  };

  const meals = useKind('mealplan').length;
  const PAGES = [
    { id: 'pup', icon: 'paw', title: s.household.name, note: 'Photo, birthday, breed, food and vet' },
    { id: 'meals', icon: 'bowl', title: 'Meals', note: meals ? `${meals} a day, with reminders` : 'Set his meal times' },
    { id: 'people', icon: 'people', title: 'People', note: s.members.map((m) => m.display_name).filter(Boolean).join(', ') || 'Your name and the join code' },
    { id: 'look', icon: 'sun', title: 'Look', note: `${lookById(theme.look).name}, just for you` },
    { id: 'notifications', icon: 'bell', title: 'Notifications', note: 'Meals, potty and each other' },
  ];
  const here = PAGES.find((x) => x.id === page);

  return (
    <Sheet
      title={here ? here.title : 'Settings'}
      onClose={() => { saveAll(); onClose(); }}
      onBack={here && (() => { saveAll(); go(null); })}
    >
      <div ref={top} key={page || 'menu'} className="set-page">
        {!here && (
          <>
            <ul className="set-menu">
              {PAGES.map((x) => (
                <li key={x.id}>
                  <button onClick={() => go(x.id)}>
                    <Icon name={x.icon} size={21} />
                    <span><b>{x.title}</b><small>{x.note}</small></span>
                    <Icon name="right" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          <section className="set-group">
            <p className="muted small">
              {s.user.email} · {status === 'error' ? 'sync trouble, retrying' : status === 'offline' ? 'offline, will sync later' : 'synced'}
            </p>
            <button className="btn ghost danger" onClick={() => signOut()}>
              Sign out
            </button>
          </section>
          </>
        )}
        {page === 'pup' && (
          <section className="set-group">
            <div className="avatar-row">
              <button className="avatar big" onClick={() => avatarInput.current.click()} aria-label="Change his photo">
                {p.photoPath ? <Thumb path={p.photoPath} className="avatar-img" /> : <Icon name="camera" size={24} />}
              </button>
              <input
                ref={avatarInput}
                type="file"
                accept="image/*"
                hidden
                onChange={async (e) => {
                  const f = e.target.files && e.target.files[0];
                  e.target.value = '';
                  if (!f) return;
                  setBusy(true);
                  try {
                    const { path } = await uploadPhoto(s.household.id, f);
                    saveProfile({ photoPath: path });
                  } catch (err) {
                    toast(err.message);
                  }
                  setBusy(false);
                }}
              />
              <div className="grow">
                <Field label="Name">
                  <input className="input" value={pup} onChange={(e) => setPup(e.target.value)} />
                </Field>
                {busy && <small className="muted">Uploading…</small>}
              </div>
            </div>
            <div className="two">
              <Field label="Birthday" hint={birthday ? ageLabel(birthday) : undefined}>
                <input className="input" type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} />
              </Field>
              <Field label="Came home">
                <input className="input" type="date" value={homeDate} onChange={(e) => setHomeDate(e.target.value)} />
              </Field>
            </div>
            <Field label="Breed">
              <input className="input" value={breed} onChange={(e) => setBreed(e.target.value)} />
            </Field>
            <Field label="Food">
              <input className="input" placeholder="Brand and formula" value={food} onChange={(e) => setFood(e.target.value)} />
            </Field>
            <Field label="Vet">
              <input className="input" placeholder="Clinic and phone" value={vet} onChange={(e) => setVet(e.target.value)} />
            </Field>
          </section>
        )}
        {page === 'meals' && <MealSchedule />}
        {page === 'people' && (
          <section className="set-group">
            <Field label="Your name" hint="Shown on everything you log">
              <input className="input" value={me} onChange={(e) => setMe(e.target.value)} placeholder="Ethan" />
            </Field>
            <ul className="members">
              {s.members.map((m) => (
                <li key={m.user_id}>
                  <span className="who">{(m.display_name || '?').slice(0, 1).toUpperCase()}</span>
                  <b>{m.display_name || 'No name yet'}</b>
                  {m.user_id === s.user.id && <small className="muted">you</small>}
                </li>
              ))}
            </ul>
            <div className="join-code">
              <div>
                <small>Join code</small>
                <b>{s.household.join_code}</b>
              </div>
              <button
                className="btn ghost small"
                onClick={async () => {
                  const text = `Join ${s.household.name} on pup+: open ${location.origin}, make an account, tap “Join with a code” and enter ${s.household.join_code}`;
                  if (navigator.share) navigator.share({ text }).catch(() => {});
                  else {
                    await navigator.clipboard.writeText(text);
                    toast('Invite copied');
                  }
                }}
              >
                Share invite
              </button>
            </div>
          </section>
        )}
        {page === 'look' && <CustomizePage />}
        {page === 'notifications' && <Notifications />}
      </div>
    </Sheet>
  );
}

function MealSchedule() {
  const meals = useKind('mealplan');
  const sorted = [...meals].sort((a, b) => toMin(a.time) - toMin(b.time));
  return (
    <section className="set-group">
      <p className="muted small">Both phones get a reminder at each meal time if nobody has logged it.</p>
      {sorted.map((m) => (
        <div key={m.id} className="meal-edit">
          <input className="input" value={m.label} onChange={(e) => put('mealplan', { ...m, label: e.target.value })} aria-label="Meal name" />
          <input className="input time" type="time" value={m.time} onChange={(e) => e.target.value && put('mealplan', { ...m, time: e.target.value })} aria-label={`${m.label} time`} />
          <input className="input amt" value={m.amount || ''} placeholder="Amount" onChange={(e) => put('mealplan', { ...m, amount: e.target.value })} aria-label={`${m.label} amount`} />
          <button className="icon-btn small" aria-label={`Remove ${m.label}`} onClick={() => removeWithUndo(m.id, `${m.label} removed`)}>
            <Icon name="x" size={16} />
          </button>
        </div>
      ))}
      <button
        className="btn ghost small"
        onClick={() => {
          const last = sorted[sorted.length - 1];
          const t = last ? Math.min(23 * 60, toMin(last.time) + 180) : 7 * 60;
          put('mealplan', { label: 'Meal', time: `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`, amount: '', active: true, order: Date.now() });
        }}
      >
        <Icon name="plus" size={16} /> Add meal
      </button>
      {sorted.length > 0 && <p className="muted small">{sorted.map((m) => `${m.label} ${hhmmLabel(m.time)}`).join(' · ')}</p>}
    </section>
  );
}

function Notifications() {
  const [on, setOn] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    currentSubscription().then((s) => setOn(!!s)).catch(() => setOn(false));
  }, []);
  return (
    <section className="set-group">
      <p className="muted small">Meal and potty reminders, and a ping when the other person logs something. Per phone.</p>
      {!pushSupported() && !isStandalone() ? (
        <p className="note">On iPhone: tap Share → Add to Home Screen, open pup+ from there, then turn these on.</p>
      ) : (
        <button
          className={`btn ${on ? 'ghost' : 'primary'}`}
          disabled={busy || on === null}
          onClick={async () => {
            setBusy(true);
            setErr('');
            try {
              if (on) {
                await disablePush();
                setOn(false);
              } else {
                await enablePush();
                setOn(true);
                toast('Notifications on');
              }
            } catch (e) {
              setErr(e.message);
            }
            setBusy(false);
          }}
        >
          <Icon name="bell" size={16} /> {on ? 'Turn off on this phone' : 'Turn on for this phone'}
        </button>
      )}
      {err && <p className="error">{err}</p>}
      <PottyReminders />
    </section>
  );
}

/** Shared by both phones: stored on the pup's profile, read by the server (pup_potty_notes). */
function PottyReminders() {
  useKind('profile');
  const r = profile().pottyReminders || {};
  const on = r.on !== false;
  const from = r.quietFrom || '23:00';
  const to = r.quietTo || '06:00';
  const save = (changes) => saveProfile({ pottyReminders: { on, quietFrom: from, quietTo: to, ...changes } });
  return (
    <div className="potty-reminders">
      <label className="toggle-row">
        <span>
          <b>Potty reminders</b>
          <small>When he’s likely to need to go, from his usual gaps at that time of day, after meals and after naps. A second nudge if nobody logs a trip.</small>
        </span>
        <input type="checkbox" checked={on} onChange={(e) => save({ on: e.target.checked })} />
      </label>
      {on && (
        <div className="quiet-row">
          <span>Quiet from</span>
          <input className="input time" type="time" value={from} onChange={(e) => e.target.value && save({ quietFrom: e.target.value })} aria-label="Quiet hours start" />
          <span>to</span>
          <input className="input time" type="time" value={to} onChange={(e) => e.target.value && save({ quietTo: e.target.value })} aria-label="Quiet hours end" />
        </div>
      )}
      {on && <p className="muted small">No reminders while he’s asleep or crated with nobody home. In quiet hours, only right after he wakes up.</p>}
    </div>
  );
}
