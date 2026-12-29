import type { ReactNode } from 'react';
import { href, useRoute } from './lib/route.ts';
import { useStore, type SyncState } from './lib/store.ts';
import { useUpdate } from './lib/update.ts';
import { About, SignIn } from './screens/Account.tsx';
import { Clock, runningClock } from './screens/Clock.tsx';
import { Lab, LabQuestion, Ways } from './screens/Lab.tsx';
import { MarkEssay, MarkList } from './screens/Mark.tsx';
import { Recall } from './screens/Recall.tsx';
import { Today } from './screens/Today.tsx';
import { CardWindow } from './ui/bits.tsx';

const NAV: { to: string; label: string; icon: ReactNode }[] = [
  { to: '', label: 'Today', icon: <path d="M5 4h14v16H5zM9 4v16M12 9h4M12 13h4" /> },
  { to: 'recall', label: 'Recall', icon: <path d="M4 8h12v11H4zM8 8V5h12v11h-4" /> },
  { to: 'lab', label: 'Lab', icon: <path d="M5 6h14M5 12h9M5 18h5M17 15v6M14 18h6" /> },
  { to: 'clock', label: 'Clock', icon: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></> },
  { to: 'mark', label: 'Mark', icon: <path d="M4 13l5 5L20 6" /> },
];
const SYNC: Record<SyncState, string> = { saved: 'Saved', busy: 'Saving', waiting: 'Saved on this device', 'signed-out': 'Sign in to save online', trouble: 'Saved on this device' };

export function App() {
  const s = useStore(), [screen = '', a, b] = useRoute(), update = useUpdate();
  if (!s.ready) return null;
  if (!s.account || !s.pack) return <SignIn />;
  if (screen === 'signin') return <SignIn again onDone={() => { location.hash = '#/'; }} />;
  const running = runningClock();
  // While the exam clock runs, the clock is the whole screen.
  if (screen === 'clock' && running) return <Clock />;
  const view = () => {
    switch (screen) {
      case 'day': return <Today key={a} date={a} />;
      case 'recall': return <Recall key={b ?? 'all'} set={a === 'set' ? b : undefined} />;
      case 'lab': return a === 'set' ? <Lab key={b} set={b} /> : a === 'ways' && (b === 'begum' || b === 'tharoor') ? <Ways key={b} book={b} /> : a ? <LabQuestion key={a} id={a} /> : <Lab />;
      case 'clock': return <Clock key={a} step={a} />;
      case 'mark': return a ? <MarkEssay key={a} essay={a} /> : <MarkList />;
      case 'about': return <About />;
      default: return <Today />;
    }
  };
  const at = screen === 'day' ? '' : screen;
  return (
    <CardWindow>
      <a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.querySelector<HTMLElement>('h1')?.focus(); }}>Skip to the content</a>
      <header className="top">
        <a className="name" href={href()}>POL113 <span>Politics in Action</span></a>
        <a className={`sync ${s.canSave ? s.sync : 'trouble'}`} href={s.sync === 'signed-out' ? href('signin') : href('about')}>{s.canSave ? SYNC[s.sync] : 'Not saving'}</a>
      </header>
      <nav className="tabs" aria-label="Main">
        {NAV.map(n => <a key={n.to} href={href(...(n.to ? [n.to] : []))} aria-current={at === n.to ? 'page' : undefined}><svg viewBox="0 0 24 24" aria-hidden="true">{n.icon}</svg>{n.label}</a>)}
      </nav>
      <div className="body">
        {running && screen !== 'clock' && <p className="strip"><a href={href('clock')}>The exam clock is running. Go back to it</a></p>}
        {update && !running && screen !== 'about' && <p className="strip"><a href={href('about')}>A new version is ready</a></p>}
        {view()}
      </div>
    </CardWindow>
  );
}
