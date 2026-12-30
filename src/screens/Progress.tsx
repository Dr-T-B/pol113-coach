import { useEffect, useState } from 'react';
import { stepId } from '../lib/rules.ts';
import { useStore } from '../lib/store.ts';
import { fetchProgress } from '../lib/sync.ts';
import type { Progress as Data } from '../lib/types.ts';
import { Page, plural } from '../ui/bits.tsx';

/** For the parent account only. The database refuses anyone else. */
export function Progress() {
  const { pack } = useStore(), [data, setData] = useState<Data | 'loading' | 'offline' | 'trouble'>('loading');
  useEffect(() => {
    let live = true;
    const load = () => { if (!document.hidden) void fetchProgress().then(d => { if (live) setData(old => typeof d === 'string' && typeof old === 'object' ? old : d); }); };
    load(); const t = setInterval(load, 60_000); document.addEventListener('visibilitychange', load);
    return () => { live = false; clearInterval(t); document.removeEventListener('visibilitychange', load); };
  }, []);
  if (!pack) return null;
  if (typeof data === 'string') return <Page title="Her progress"><p className="note">{data === 'loading' ? 'Loading…' : data === 'offline' ? 'You need a connection to see this.' : 'This couldn’t be loaded. Try again in a minute.'}</p></Page>;
  const wording = (id: string) => pack.questions.find(q => q.id === id)?.wording ?? 'A question', essay = (k: string | null) => pack.essays.find(e => e.key === k);
  const marked = pack.essays.filter(e => data.marked.includes(e.key)), extra = data.marked.filter(k => k?.startsWith('extra')).length;
  const totalSteps = pack.units.reduce((n, u) => n + u.steps.length, 0);
  const doneSteps = pack.units.reduce((n, u) => n + u.steps.filter((_, i) => data.steps.includes(stepId(u.index, i))).length, 0);
  return (
    <Page title="Her progress" intro={doneSteps || data.plans.length || data.sittings.length || data.marked.length ? `${doneSteps} of ${totalSteps} steps finished.` : 'She hasn’t recorded any progress yet.'}>
      <p className="muted">You can see what she has finished. You can’t see what she writes, her marks or her targets. The app tells her this.</p>
      <h2>Unit by unit</h2>
      <table className="marks"><thead><tr><th scope="col">Unit</th><th scope="col">Steps done</th></tr></thead><tbody>{pack.units.map(u => {
        const done = u.steps.filter((_, i) => data.steps.includes(stepId(u.index, i)));
        return <tr key={u.index}><th scope="row">{u.title}</th><td>{done.length} of {u.steps.length}</td></tr>;
      })}</tbody></table>
      <h2>Attempts</h2>
      <dl className="counts"><div><dt>{data.plans.length === 1 ? 'Plan made' : 'Plans made'}</dt><dd>{data.plans.length}</dd></div><div><dt>{data.sittings.length === 1 ? 'Sitting completed' : 'Sittings completed'}</dt><dd>{data.sittings.length}</dd></div><div><dt>{data.marked.length === 1 ? 'Essay marked' : 'Essays marked'}</dt><dd>{data.marked.length}</dd></div></dl>
      {data.sittings.length > 0 && <><h3>Sittings completed</h3><ul>{data.sittings.map((s, i) => <li key={i}>{s.mode === 'full' ? 'Full two-essay paper' : essay(s.essay)?.title ?? 'One essay'}</li>)}</ul></>}
      {(marked.length > 0 || extra > 0) && <><h3>Essays she has marked</h3><ul>{marked.map(e => <li key={e.key}>{e.title}</li>)}{extra > 0 && <li>{plural(extra, 'other essay')}</li>}</ul></>}
      {data.plans.length > 0 && <><h3>Plans</h3><ul>{data.plans.map((p, i) => <li key={i}>{wording(p.question)}</li>)}</ul></>}
      <h2>Practice</h2>
      <ul><li>Recall: {data.cards_right} of {pack.cards.length} cards right last time, {data.cards_missed} missed</li><li>Find It: {plural(data.found, 'passage')} found</li><li>Debates and writing tasks: {data.practice} done</li></ul>
    </Page>
  );
}
