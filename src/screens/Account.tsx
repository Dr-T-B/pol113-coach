import { useState, type FormEvent } from 'react';
import { signIn, signOut, syncNow } from '../lib/sync.ts';
import { useStore } from '../lib/store.ts';
import { applyUpdate, useUpdate } from '../lib/update.ts';
import { landParent } from '../lib/route.ts';
import { Confirm, Page } from '../ui/bits.tsx';

const SAY = {
  wrong: 'That email and password don’t match. Check both and try again.',
  'not-a-member': 'This account can’t use the app.',
  other: 'Someone else is signed in on this device. Sign out first, then try again.',
  offline: 'There’s no connection. You need one the first time you sign in.',
  trouble: 'The app couldn’t reach its server. Wait a minute, then try again.',
};
export function SignIn({ again = false, onDone }: { again?: boolean; onDone?: () => void }) {
  const { account } = useStore();
  const [email, setEmail] = useState(account?.email ?? ''), [password, setPassword] = useState(''), [see, setSee] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return;
    if (!email.trim() || !password) { setProblem('Enter your email and your password.'); return; }
    setBusy(true); setProblem('');
    const r = await signIn(email.trim(), password).catch(() => 'trouble' as const);
    setBusy(false);
    if (r === 'ok') { landParent(); onDone?.(); } else setProblem(SAY[r]);
  };
  return (
    <main id="main" className="signin">
      <div className="booklet" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <form onSubmit={submit} aria-labelledby="si">
        <h1 id="si">{again ? 'Sign in again' : 'POL113 Coach'}</h1>
        <p>{again ? 'Your work is safe on this device. Sign in to save it online too.' : 'Practice for two essays on your set books.'}</p>
        <p className="field"><label htmlFor="email">Email</label><input id="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} enterKeyHint="next" required value={email} onChange={e => { setEmail(e.target.value); setProblem(''); }} /></p>
        <p className="field"><label htmlFor="password">Password</label><span className="withbtn"><input id="password" type={see ? 'text' : 'password'} autoComplete="current-password" enterKeyHint="done" required value={password} onChange={e => { setPassword(e.target.value); setProblem(''); }} />
          <button type="button" className="btn" aria-pressed={see} onClick={() => setSee(!see)}>{see ? 'Hide' : 'Show'}</button></span></p>
        <p role="alert" className="problem">{problem}</p>
        <button className="btn main wide" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}

export function About() {
  const s = useStore(), waiting = s.dirty().length, [asking, setAsking] = useState(false), [unsavedWarn, setUnsavedWarn] = useState(false), ready = useUpdate();
  const attemptSignOut = async (force = false) => {
    const res = await signOut(force);
    if (res === 'unsaved') setUnsavedWarn(true);
  };
  return (
    <Page title="About this app">
      <h2>Your work</h2>
      <p>{!s.canSave ? 'This browser is not letting the app save. Turn off private browsing, then open it again.' : waiting ? `Saved on this device. ${waiting} ${waiting === 1 ? 'change is' : 'changes are'} waiting to be saved online.` : 'Everything is saved on this device and online.'}</p>
      <div className="row"><button type="button" className="btn" onClick={() => void syncNow()}>Save online now</button>{s.sync === 'signed-out' && <a className="btn main" href="#/signin">Sign in again</a>}</div>
      {s.account?.role === 'student' && <><h2>Who can see it</h2><p>Your parent’s account shows which steps you’ve finished and how many attempts you’ve made. It never shows what you write, your marks or your targets.</p></>}
      <h2>What this is</h2>
      <p>Practice material written for this module. It isn’t from Queen Mary, and it doesn’t predict the questions or your grade. For study only: nothing here goes into the exam room.</p>
      <p>Study content: version {s.pack?.version}.</p>
      {ready && <><h2>Update</h2><p>A new version of the app is ready.</p><button type="button" className="btn main" onClick={applyUpdate}>Update now</button></>}
      <h2>Account</h2>
      <p>Signed in as {s.account?.email}.</p>
      <button type="button" className="btn" onClick={() => { setUnsavedWarn(false); setAsking(true); }}>Sign out</button>
      {unsavedWarn && waiting > 0 && <div className="note" role="alert"><p><b>You have unsaved changes on this device.</b> Connect to the internet and save online before signing out, or you will lose them.</p>
        <div className="row"><button type="button" className="btn danger" onClick={() => void attemptSignOut(true)}>Sign out and lose unsaved changes</button></div></div>}
      {asking && <Confirm title="Sign out of this device?" yes="Sign out" no="Stay signed in" onYes={() => void attemptSignOut(false)} onClose={() => setAsking(false)}>
        {waiting ? `${waiting} ${waiting === 1 ? 'change has' : 'changes have'} not been saved online yet. If you sign out without a connection, you will lose ${waiting === 1 ? 'it' : 'them'}.` : 'Your work stays online. It will be removed from this device.'}</Confirm>}
    </Page>
  );
}
