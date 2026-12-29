import type { ReactNode } from 'react';
import { href, useRoute } from './lib/route.ts';
import { useStore, type SyncState } from './lib/store.ts';
import { useUpdate } from './lib/update.ts';
import { About, SignIn } from './screens/Account.tsx';
import { Clock, ClockWatch, runningClock } from './screens/Clock.tsx';
import { FindIt } from './screens/FindIt.tsx';
import { Lab, LabQuestion, Ways } from './screens/Lab.tsx';
import { Lesson, Lessons } from './screens/Lessons.tsx';
import { MarkEssay, MarkList } from './screens/Mark.tsx';
import { Practice, PracticeItem } from './screens/Practice.tsx';
import { Progress } from './screens/Progress.tsx';
import { Recall } from './screens/Recall.tsx';
import { Reference } from './screens/Reference.tsx';
import { Today } from './screens/Today.tsx';
import { CardWindow } from './ui/bits.tsx';

interface Link { to: string; label: string; icon: ReactNode }
const PARENT: Link = { to: 'progress', label: 'Progress', icon: <path d="M5 20V11M12 20V5M19 20v-6" /> };
const NAV: Link[] = [
  { to: '', label: 'Today', icon: <path d="M5 4h14v16H5zM9 4v16M12 9h4M12 13h4" /> },
  { to: 'lessons', label: 'Lessons', icon: <path d="M12 6c-2-1.6-4.6-2-8-2v14c3.4 0 6 .4 8 2 2-1.6 4.6-2 8-2V4c-3.4 0-6 .4-8 2zM12 6v14" /> },
  { to: 'recall', label: 'Recall', icon: <path d="M4 8h12v11H4zM8 8V5h12v11h-4" /> },
  { to: 'lab', label: 'Lab', icon: <path d="M5 6h14M5 12h9M5 18h5M17 15v6M14 18h6" /> },
  { to: 'clock', label: 'Clock', icon: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></> },
  { to: 'mark', label: 'Mark', icon: <path d="M4 13l5 5L20 6" /> },
  { to: 'find', label: 'Find It', icon: <><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5 5" /></> },
  { to: 'practice', label: 'Practice', icon: <path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3" /> },
  { to: 'reference', label: 'Reference', icon: <path d="M6 4h12v16H6zM9 8h6M9 12h6M9 16h3" /> },
];
const SYNC: Record<SyncState, string> = { saved: 'Saved', busy: 'Saving', waiting: 'Saved on this device', 'signed-out': 'Sign in to save online', trouble: 'Saved on this device' };

export function App() {
  const s = useStore(), [screen] = useRoute(), running = s.ready && s.account && s.pack ? runningClock() : null;
  return <>{running && <ClockWatch key={running.start} clock={running} here={screen === 'clock'} />}<Screens /></>;
}

function Screens() {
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
      case 'lessons': return a ? <Lesson key={a} id={a} /> : <Lessons />;
      case 'find': return <FindIt key={b ?? 'all'} set={a === 'set' ? b : undefined} />;
      case 'practice': return a ? <PracticeItem key={a} id={a} /> : <Practice />;
      case 'reference': return <Reference />;
      case 'progress': return s.account?.role === 'parent' ? <Progress /> : <Today />;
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
        {(s.account.role === 'parent' ? [PARENT, ...NAV] : NAV).map(n => <a key={n.to} href={href(...(n.to ? [n.to] : []))} aria-current={at === n.to ? 'page' : undefined}><svg viewBox="0 0 24 24" aria-hidden="true">{n.icon}</svg>{n.label}</a>)}
      </nav>
      <div className="body">
        {running && screen !== 'clock' && <aside className="strip" aria-label="Notice"><a href={href('clock')}>The exam clock is running. Go back to it</a></aside>}
        {update && !running && screen !== 'about' && <aside className="strip" aria-label="Notice"><a href={href('about')}>A new version is ready</a></aside>}
        {view()}
      </div>
    </CardWindow>
  );
}
