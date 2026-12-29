import { useState } from 'react';
import { countdown, longDay } from '../lib/rules.ts';
import { href } from '../lib/route.ts';
import { store, useStore } from '../lib/store.ts';
import type { Debate, PracticeData, Task } from '../lib/types.ts';
import { useNow, useToday } from '../lib/useNow.ts';
import { BOOK, BookSwitch, Choice, Field, NotYet, Page, Rich, useBook } from '../ui/bits.tsx';

const stateOf = (id: string) => store.get<PracticeData>('practice', id);

export function Practice() {
  const { pack } = useStore(), today = useToday(), [book, setBook] = useBook();
  if (!pack) return null;
  if (!pack.more) return <NotYet title="Practice" />;
  const list = (items: (Debate | Task)[], sub: (x: any) => string) => <ul className="list">{items.filter(x => x.book === book).map(x => {
    const s = stateOf(x.id);
    return <li key={x.id}><a className={`rowbtn ${x.book}`} href={href('practice', x.id)}><span>{x.title}<br /><small>{sub(x)}</small></span><span className="muted">{s?.done ? 'Done' : s ? 'Started' : x.from > today ? `Uses ${longDay(x.from).split(' ')[0]}’s chapters` : ''}</span></a></li>;
  })}</ul>;
  return (
    <Page title="Practice" intro="Extra practice, for when you have time to spare. The day’s plan comes first.">
      <BookSwitch value={book} onChange={setBook} />
      <h2>Debates</h2>
      <p>Read both sides, then decide. There is no right answer.</p>
      {list(pack.more.debates, (d: Debate) => d.question)}
      <h2>Writing tasks</h2>
      <p>Ten minutes each, by hand. Each one fixes one problem.</p>
      {list(pack.more.tasks, (t: Task) => `Helps with ${t.helps.toLowerCase()}`)}
    </Page>
  );
}
export function PracticeItem({ id }: { id: string }) {
  const { pack } = useStore();
  if (!pack) return null;
  if (!pack.more) return <NotYet title="Practice" />;
  const d = pack.more.debates.find(x => x.id === id), t = pack.more.tasks.find(x => x.id === id);
  return d ? <DebatePage d={d} /> : t ? <TaskPage t={t} /> : <Page title="Nothing here"><p><a className="btn" href={href('practice')}>Back to Practice</a></p></Page>;
}
const put = (id: string, p: Partial<PracticeData>) => store.set<PracticeData>('practice', id, { ...(stateOf(id) ?? { made: new Date().toISOString() }), ...p });
const Back = () => <p><a className="btn" href={href('practice')}>Back to Practice</a></p>;

function DebatePage({ d }: { d: Debate }) {
  useStore();
  const s = stateOf(d.id), [problem, setProblem] = useState('');
  const save = () => { if (!s?.paper && !s?.text?.trim()) setProblem('Write your judgement first. If it’s on paper, choose “On paper”.'); else { setProblem(''); put(d.id, { done: true }); } };
  return (
    <Page title={d.title}>
      <p className={`facts ${d.book}`}>{BOOK[d.book].title}</p>
      <p className="wording">{d.question}</p>
      <div className="sides">{d.positions.map(p => <section key={p.name}><h2>{p.name}</h2><p><Rich text={p.case} codes /></p><p className="muted">Cards: <Rich text={p.cards.join(', ')} codes /></p></section>)}</div>
      {d.note && <p className="care"><b>Take care:</b> <Rich text={d.note} codes /></p>}
      {d.sources.map(x => <p key={x.url}>{x.who}, <a href={x.url} target="_blank" rel="noreferrer">{x.title}</a></p>)}
      <h2>You decide</h2>
      <p><Rich text={d.judge} codes /></p>
      {s?.done ? <><div className="yours"><p className="pre">{s.paper && !s.text ? 'Your judgement is on paper.' : s.text}</p></div><div className="row"><button type="button" className="btn" onClick={() => put(d.id, { done: false })}>Change it</button><a className="btn main" href={href('practice')}>Back to Practice</a></div></> : <>
        <Choice label="Where are you writing?" value={s?.paper ? 'paper' : 'here'} onChange={v => { setProblem(''); put(d.id, { paper: v === 'paper' }); }} options={[{ value: 'here', label: 'Here' }, { value: 'paper', label: 'On paper' }]} />
        {!s?.paper && <Field label="Your judgement, in two or three sentences" rows={4} value={s?.text ?? ''} onChange={v => { setProblem(''); put(d.id, { text: v }); }} />}
        <p role="alert" className="problem">{problem}</p>
        <button type="button" className="btn main wide" onClick={save}>{s?.paper ? 'I’ve written it' : 'Save my judgement'}</button></>}
    </Page>
  );
}
function TaskPage({ t }: { t: Task }) {
  useStore();
  const s = stateOf(t.id), now = useNow(250), left = s?.started ? s.started + t.minutes * 60_000 - now : 0;
  const checks = t.check.map((_, i) => s?.checks?.[i] ?? false);
  return (
    <Page title={t.title}>
      <p className={`facts ${t.book}`}>{BOOK[t.book].title} <span className="mins">[{t.minutes}<span className="sr"> minutes</span>]</span></p>
      <p><b>Question:</b> {t.question}</p>
      <p><b>Start with:</b> <Rich text={t.start_with} codes /></p>
      <ol>{t.steps.map(x => <li key={x}><Rich text={x} codes /></li>)}</ol>
      <p className="muted">Cards: <Rich text={t.cards.join(', ')} codes /></p>
      {!s?.started ? <button type="button" className="btn main wide" onClick={() => put(t.id, { started: Date.now() })}>Start {t.minutes} minutes</button>
        : !s.written ? <><p className={`timer ${left <= 0 ? 'over' : ''}`} role="timer" aria-label="Time left">{left > 0 ? countdown(left) : 'Time'}</p><button type="button" className="btn main wide" onClick={() => put(t.id, { written: true })}>I’ve written it. Check it</button></>
          : <><h2>Check it yourself</h2>
            <ul className="checks">{t.check.map((c, i) => <li key={c}><label><input type="checkbox" checked={checks[i]} onChange={e => put(t.id, { checks: checks.map((x, j) => j === i ? e.target.checked : x) })} /><span><Rich text={c} /></span></label></li>)}</ul>
            {s.done ? <><p className="note">Done.</p><div className="row"><button type="button" className="btn" onClick={() => put(t.id, { started: undefined, written: false, checks: [], done: false })}>Do it again</button><a className="btn main" href={href('practice')}>Back to Practice</a></div></>
              : <button type="button" className="btn main wide" onClick={() => put(t.id, { done: true })}>Finish</button>}</>}
      {!s?.started && <Back />}
    </Page>
  );
}
