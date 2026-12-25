import { useEffect, useState } from 'react';
import { Icon, PawMark, Toast } from './components/ui.jsx';
import SettingsSheet from './components/SettingsSheet.jsx';
import HomeView from './views/HomeView.jsx';
import CareView from './views/CareView.jsx';
import PhotosView, { Thumb } from './views/PhotosView.jsx';
import TrainingView from './views/TrainingView.jsx';
import StatsView from './views/StatsView.jsx';
import { AuthScreen, SetupScreen } from './views/Onboarding.jsx';
import { scrollToTop } from './lib/scroller.js';
import { useSession, useAuthListener } from './session.js';
import { useRecord, useSyncStatus, useVersion } from './store.js';
import { checkBadges } from './streaks.js';
import { useQuickLog, useWalkOnLockScreen } from './lib/quickLog.js';
import { useWatchKey } from './lib/watch.js';
import { useApplyTheme } from './lib/theme.js';
import { ageLabel, dayKey, daysBetween } from './lib/dates.js';

const TABS = [
  { id: 'home', name: 'Today', icon: 'home', View: HomeView },
  { id: 'care', name: 'Care', icon: 'care', View: CareView },
  { id: 'photos', name: 'Memories', icon: 'photos', View: PhotosView },
  { id: 'training', name: 'Training', icon: 'target', View: TrainingView },
  { id: 'stats', name: 'Patterns', icon: 'stats', View: StatsView },
];
const fromHash = () => {
  const h = location.hash.replace('#', '').replace(/^notes$/, 'training');
  return TABS.some((t) => t.id === h) ? h : 'home';
};

export default function App() {
  useApplyTheme();
  useAuthListener();
  const s = useSession();

  useEffect(() => {
    if (s.ready || s.user) window.__hideSplash && window.__hideSplash();
  }, [s.ready, s.user]);

  if (!s.ready && !s.user) return null;
  if (!s.user) return <AuthScreen />;
  if (!s.household) return s.ready ? <SetupScreen /> : null;
  return <Main />;
}

function Main() {
  const s = useSession();
  const [tab, setTab] = useState(fromHash);
  const [settings, setSettings] = useState(false);
  const p = useRecord(s.household.id) || {};
  const status = useSyncStatus();
  const version = useVersion();
  useQuickLog();
  useWalkOnLockScreen();
  useWatchKey(s.user && s.user.id, s.household.id);

  // New badges, a moment after anything changes.
  useEffect(() => {
    const t = setTimeout(checkBadges, 1200);
    return () => clearTimeout(t);
  }, [version]);

  useEffect(() => {
    const on = () => setTab(fromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = (id) => {
    if (id === tab) scrollToTop(true);
    location.hash = id;
    setTab(id);
  };
  const { View } = TABS.find((t) => t.id === tab);
  const age = p.birthday ? ageLabel(p.birthday) : p.homeDate ? `home ${daysBetween(p.homeDate, dayKey())} days` : '';

  return (
    <div className="app">
      <div className="clock-shade" aria-hidden="true" />
      <div className="scroller">
      <div className="app-col">
      <header className="topbar">
        <button className="pup-id" onClick={() => setSettings(true)}>
          <span className="avatar">{p.photoPath ? <Thumb path={p.photoPath} className="avatar-img" /> : <PawMark size={26} />}</span>
          <span>
            <b>{s.household.name}</b>
            {age && <small>{age}</small>}
          </span>
        </button>
        <div className="top-right">
          {(status === 'error' || status === 'offline') && <span className={`sync-dot s-${status}`} title={status === 'offline' ? 'Offline, will sync' : 'Sync trouble, retrying'} />}
          <button className="icon-btn" onClick={() => setSettings(true)} aria-label="Settings">
            <Icon name="settings" />
          </button>
        </div>
      </header>

      <main className="main" key={tab}>
        <View />
      </main>
      </div>
      </div>

      <div className="tabbar">
        <nav className="tabs" aria-label="Sections">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)} aria-label={t.name} aria-current={tab === t.id ? 'page' : undefined}>
              <Icon name={t.icon} size={22} />
              <span>{t.name}</span>
            </button>
          ))}
        </nav>
      </div>

      <Toast />
      {settings && <SettingsSheet onClose={() => setSettings(false)} />}
    </div>
  );
}
