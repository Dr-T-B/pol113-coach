import { useEffect, useState } from 'react';
import { dateOf, longDay, stepId, timeOf } from '../lib/rules.ts';
import { useStore } from '../lib/store.ts';
import { fetchProgress } from '../lib/sync.ts';
import type { Progress as Data } from '../lib/types.ts';
import { useToday } from '../lib/useNow.ts';
import { hours, Page, plural } from '../ui/bits.tsx';

/** For the parent account only. The database refuses anyone else. */
export function Progress() {
  const { pack } = useStore(), today = useToday(), [data, setData] = useState<Data | 'loading' | 'offline' | 'trouble'>('loading');
  useEffect(() => {
    let live = true;
    const load = () => { if (!document.hidden) void fetchProgress().then(d => { if (live) setData(old => typeof d === 'string' && typeof old === 'object' ? old : d); }); };
    load(); const t = setInterval(load, 60_000); document.addEventListener('visibilitychange', load);
    return () => { live = false; clearInterval(t); document.removeEventListener('visibilitychange', load); };
  }, []);
  if (!pack) return null;
  if (typeof data === 'string') return <Page title="Her progress"><p className="note">{data === 'loading' ? 'Loading…' : data === 'offline' ? 'You need a connection to see this.' : 'This couldn’t be loaded. Try again in a minute.'}</p></Page>;
  const when = data.last_active ? Date.parse(data.last_active) : null, wording = (id: string) => pack.questions.find(q => q.id === id)?.wording ?? 'A question', essay = (k: string | null) => pack.essays.find(e => e.key === k);
  const sittings = [...data.sittings].sort((a, b) => b.start - a.start), plans = [...data.plans].sort((a, b) => b.made.localeCompare(a.made)), marked = pack.essays.filter(e => data.marked.includes(e.key)), extra = data.marked.filter(k => k?.startsWith('extra')).length;
  return (
    <Page title="Her progress" intro={when ? `Last active at ${timeOf(when)} on ${longDay(dateOf(when))}.` : 'She hasn’t used the app yet.'}>
      <p className="muted">You can see what she has finished. You can’t see what she writes, her marks or her targets. The app tells her this.</p>
      <h2>Day by day</h2>
      <table className="marks"><thead><tr><th scope="col">Day</th><th scope="col">Steps done</th></tr></thead><tbody>{pack.days.map(d => {
        const done = d.steps.filter((_, i) => data.steps.includes(stepId(d.date, i))), mins = done.reduce((n, s) => n + s.minutes, 0);
        return <tr key={d.date} className={d.date === today ? 'now' : ''}><th scope="row">{d.name}{d.date === today && ' (today)'}</th><td>{done.length} of {d.steps.length}{mins > 0 && <small> {hours(mins)}</small>}</td></tr>;
      })}</tbody></table>
      <h2>Attempts</h2>
      <dl className="counts"><div><dt>{data.plans.length === 1 ? 'Plan made' : 'Plans made'}</dt><dd>{data.plans.length}</dd></div><div><dt>{sittings.length === 1 ? 'Timed sitting' : 'Timed sittings'}</dt><dd>{sittings.length}</dd></div><div><dt>{data.marked.length === 1 ? 'Essay marked' : 'Essays marked'}</dt><dd>{data.marked.length}</dd></div></dl>
      {sittings.length > 0 && <><h3>Timed sittings</h3><ul>{sittings.map(s => <li key={s.start}>{s.mode === 'full' ? 'Full paper' : essay(s.essay)?.title ?? 'One essay'}: {longDay(dateOf(s.start))}, {timeOf(s.start)}, {Math.round((s.ended - s.start) / 60_000)} minutes</li>)}</ul></>}
      {(marked.length > 0 || extra > 0) && <><h3>Essays she has marked</h3><ul>{marked.map(e => <li key={e.key}>{e.title}</li>)}{extra > 0 && <li>{plural(extra, 'other essay')}</li>}</ul></>}
      {plans.length > 0 && <><h3>Plans</h3><ul>{plans.map((p, i) => <li key={i}>{wording(p.question)} <small className="muted">{longDay(dateOf(Date.parse(p.made)))}</small></li>)}</ul></>}
      <h2>Practice</h2>
      <ul><li>Recall: {data.cards_right} of {pack.cards.length} cards right last time, {data.cards_missed} missed</li><li>Find It: {plural(data.found, 'passage')} found</li><li>Debates and writing tasks: {data.practice} done</li></ul>
    </Page>
  );
}
