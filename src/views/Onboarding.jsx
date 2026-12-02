import { useState } from 'react';
import { PawMark, Field, Seg } from '../components/ui.jsx';
import { signIn, signUp, createHousehold, joinHousehold, signOut, useSession } from '../session.js';
import { seedNewPup } from '../model.js';
import { supabase } from '../supabase.js';

export function AuthScreen() {
  const [mode, setMode] = useState('in');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  if (!supabase) return <div className="onboard"><p className="error">pup+ isn’t connected to its database yet.</p></div>;
  return (
    <div className="onboard">
      <div className="ob-brand">
        <PawMark size={72} />
        <h1>pup<b>+</b></h1>
        <p>Potty, meals, walks, care and memories, shared between both of your phones.</p>
      </div>
      <form
        className="ob-card"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr('');
          setMsg('');
          try {
            if (mode === 'in') await signIn(email.trim(), pw);
            else if ((await signUp(email.trim(), pw)) === 'check-email') setMsg('Check your email to confirm, then come back and sign in.');
          } catch (x) {
            setErr(x.message);
          }
          setBusy(false);
        }}
      >
        <Seg value={mode} options={[{ id: 'in', name: 'Sign in' }, { id: 'up', name: 'New account' }]} onChange={setMode} />
        {mode === 'in' && <p className="muted small">Ethan: use your lifestyle+ email and password.</p>}
        <Field label="Email">
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password">
          <input className="input" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={6} required value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        {err && <p className="error">{err}</p>}
        {msg && <p className="note">{msg}</p>}
        <button className="btn primary wide" disabled={busy}>
          {busy ? 'One sec…' : mode === 'in' ? 'Sign in' : 'Create account'}
        </button>
      </form>
    </div>
  );
}

export function SetupScreen() {
  const s = useSession();
  const [mode, setMode] = useState('new');
  const [pup, setPup] = useState('');
  const [me, setMe] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="onboard">
      <div className="ob-brand">
        <PawMark size={56} />
        <h1>Set up your pup</h1>
        <p>One of you creates the pup. The other joins with the code from Settings.</p>
      </div>
      <form
        className="ob-card"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr('');
          try {
            if (mode === 'new') {
              await createHousehold(pup.trim(), me.trim());
              seedNewPup();
            } else await joinHousehold(code.trim(), me.trim());
          } catch (x) {
            setErr(x.message);
            setBusy(false);
          }
        }}
      >
        <Seg value={mode} options={[{ id: 'new', name: 'New pup' }, { id: 'join', name: 'Join with a code' }]} onChange={setMode} />
        <Field label="Your name">
          <input className="input" required value={me} onChange={(e) => setMe(e.target.value)} placeholder="Ethan" />
        </Field>
        {mode === 'new' ? (
          <Field label="Pup’s name">
            <input className="input" required value={pup} onChange={(e) => setPup(e.target.value)} placeholder="Bear" />
          </Field>
        ) : (
          <Field label="Join code" hint="6 letters, in the other phone’s Settings → People">
            <input className="input code" required maxLength={6} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABC234" autoCapitalize="characters" />
          </Field>
        )}
        {err && <p className="error">{err}</p>}
        <button className="btn primary wide" disabled={busy}>
          {busy ? 'One sec…' : mode === 'new' ? 'Create' : 'Join'}
        </button>
        <button type="button" className="btn ghost small" onClick={() => signOut()}>
          Not {s.user && s.user.email}? Sign out
        </button>
      </form>
    </div>
  );
}
