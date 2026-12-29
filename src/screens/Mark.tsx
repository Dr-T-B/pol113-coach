import { useState } from 'react';
import { longDay } from '../lib/rules.ts';
import { tick } from '../lib/progress.ts';
import { go, href } from '../lib/route.ts';
import { newId, store, useStore } from '../lib/store.ts';
import type { Criterion, Grade, MarkData, Rec } from '../lib/types.ts';
import { useToday } from '../lib/useNow.ts';
import { BOOK, Choice, Page } from '../ui/bits.tsx';

const GRADES: { value: Grade; label: string }[] = [{ value: 'two_two', label: '2:2' }, { value: 'two_one', label: '2:1' }, { value: 'first', label: 'First' }];
const NAME: Record<Grade, string> = { two_two: '2:2', two_one: '2:1', first: 'First' };
const lift = (c: Criterion, g: Grade | undefined) => g === 'two_two' ? { to: '2:1', text: c.lift_to_21 } : g === 'two_one' ? { to: 'First', text: c.lift_to_first } : null;
const marksFor = (essay: string) => store.all<MarkData>('mark').filter(m => m.data.essay === essay && !m.data.kept).sort((a, b) => b.data.made.localeCompare(a.data.made));

function Label() {
  const { pack } = useStore(), m = pack!.marking;
  return <p className="label">{m.label} <a href={m.source.url} target="_blank" rel="noreferrer">See the School’s criteria</a></p>;
}

export function MarkList() {
  const s = useStore(), today = useToday();
  if (!s.pack) return null;
  const extras = s.all<MarkData>('mark').filter(m => m.data.essay.startsWith('extra')).sort((a, b) => b.data.made.localeCompare(a.data.made));
  return (
    <Page title="Self-mark" intro="Read the whole essay once before you mark it. Then find a sentence in it to back up each choice.">
      <Label />
      <ul className="list">
        {s.pack.essays.map(e => {
          const m = marksFor(e.key)[0], open = today >= e.mark_from;
          const state = !open ? `Opens on ${longDay(e.mark_from)}` : m?.data.done ? m.data.paper ? 'Marked on paper' : m.data.editing ? 'Marked. Changes not finished' : 'Marked' : m ? 'Started' : 'Not marked yet';
          const body = <><span>{e.title}<br /><small>{BOOK[e.book].title}</small></span><span className="muted">{state}</span></>;
          return <li key={e.key}>{open ? <a className={`rowbtn ${e.book}`} href={href('mark', e.key)}>{body}</a> : <div className={`rowbtn shut ${e.book}`}>{body}</div>}</li>;
        })}
        {extras.map(m => <li key={m.id}><a className="rowbtn" href={href('mark', m.data.essay)}><span>Another essay<br /><small>{longDay(m.data.made.slice(0, 10))}</small></span><span className="muted">{m.data.done ? m.data.editing ? 'Marked. Changes not finished' : 'Marked' : 'Started'}</span></a></li>)}
      </ul>
      <p><button type="button" className="btn" onClick={() => go('mark', `extra-${newId()}`)}>Mark another essay</button></p>
    </Page>
  );
}

export function MarkEssay({ essay }: { essay: string }) {
  const s = useStore(), today = useToday(), e = s.pack?.essays.find(x => x.key === essay);
  if (!s.pack) return null;
  if (!e && !essay.startsWith('extra-')) return <Page title="No essay here"><p><a className="btn" href={href('mark')}>Back to your essays</a></p></Page>;
  if (e && today < e.mark_from) return <Page title={e.title}><p className="note">You can mark this from {longDay(e.mark_from)}.</p><p><a className="btn" href={href('mark')}>Back to your essays</a></p></Page>;
  const list = marksFor(essay), rec = list.find(m => !m.data.paper) ?? null;
  return rec?.data.done && !rec.data.editing ? <Summary rec={rec} title={e?.title ?? 'Another essay'} question={e?.question ?? null} book={e?.book} /> : <Form rec={rec} essay={essay} title={e?.title ?? 'Another essay'} />;
}

function Form({ rec, essay, title }: { rec: Rec<MarkData> | null; essay: string; title: string }) {
  const { pack } = useStore(), [id] = useState(() => rec?.id ?? newId()), [problem, setProblem] = useState('');
  const m: MarkData = rec?.data ?? { essay, made: new Date().toISOString(), grades: {}, targets: ['', '', ''] };
  const put = (p: Partial<MarkData>) => { setProblem(''); store.set<MarkData>('mark', id, { ...m, ...p }); };
  const cs = pack!.marking.criteria, targets = [0, 1, 2].map(i => m.targets[i] ?? '');
  // The weakest and most heavily marked criteria come first.
  const ideas = cs.filter(c => m.grades[c.id] && m.grades[c.id] !== 'first').sort((a, b) => Number(m.grades[b.id] === 'two_two') - Number(m.grades[a.id] === 'two_two') || b.marks - a.marks)
    .map(c => lift(c, m.grades[c.id])!.text).filter(t => !targets.includes(t)).slice(0, 4);
  const use = (t: string) => { const i = targets.findIndex(x => !x.trim()); if (i >= 0) put({ targets: targets.map((x, j) => j === i ? t : x) }); };
  const finish = () => {
    const missing = cs.filter(c => !m.grades[c.id]).map(c => c.name), blank = targets.filter(t => !t.trim()).length;
    if (missing.length || blank) { setProblem([missing.length ? `Still to mark: ${missing.join(', ')}.` : '', blank ? `Targets still to write: ${blank}.` : ''].filter(Boolean).join(' ')); return; }
    put({ done: true, editing: false });
    tick(s => s.type === 'selfmark' && s.essays!.includes(essay) && s.essays!.every(k => k === essay || marksFor(k).some(x => x.data.done)));
    void store.flush();
  };
  return (
    <Page title={title} intro="For each criterion, answer the question, then choose the standard that fits best.">
      <Label />
      {cs.map(c => {
        const g = m.grades[c.id], up = lift(c, g);
        return (
          <section key={c.id} className="criterion">
            <h2>{c.name} <span className="mins">[{c.marks} marks]</span></h2>
            <p>{c.check}</p>
            <Choice label={`Standard for ${c.name.toLowerCase()}`} hideLabel className="grades" value={g ?? null} options={GRADES} onChange={v => put({ grades: { ...m.grades, [c.id]: v } })} />
            {up && <p className="lift"><b>To reach a {up.to}:</b> {up.text}</p>}
            <details><summary>Compare the standards</summary><dl className="parts">{c.standards.map(s => <div key={s.name}><dt>{s.name}</dt><dd>{s.text}</dd></div>)}</dl></details>
          </section>);
      })}
      <section>
        <h2>Three targets for next time</h2>
        <p>Make each one something you can do.</p>
        {targets.map((t, i) => <p key={i} className="field"><label htmlFor={`t${i}`}>Target {i + 1}</label><textarea id={`t${i}`} rows={2} value={t} onChange={e => put({ targets: targets.map((x, j) => j === i ? e.target.value : x) })} /></p>)}
        {ideas.length > 0 && targets.some(t => !t.trim()) && <><p className="muted">From your weakest criteria. Tap one to use it.</p><ul className="ideas">{ideas.map(t => <li key={t}><button type="button" className="btn" onClick={() => use(t)}>{t}</button></li>)}</ul></>}
      </section>
      <p role="alert" className="problem">{problem}</p>
      <button type="button" className="btn main wide" onClick={finish}>Finish marking</button>
    </Page>
  );
}

function Summary({ rec, title, question, book }: { rec: Rec<MarkData>; title: string; question: string | null; book?: 'begum' | 'tharoor' }) {
  const s = useStore(), m = rec.data, cs = s.pack!.marking.criteria;
  const last = s.all<MarkData>('mark').filter(x => x.data.done && x.data.made < m.made && x.data.targets.some(Boolean)).sort((a, b) => b.data.made.localeCompare(a.data.made))[0];
  const isRehearsal = s.pack!.essays.find(e => e.key === m.essay)?.sat !== s.pack!.essays.find(e => e.key === m.essay)?.mark_from;
  return (
    <Page title={title}>
      <Label />
      <table className="marks"><thead><tr><th scope="col">Criterion</th><th scope="col">Your mark</th></tr></thead><tbody>{cs.map(c => <tr key={c.id}><th scope="row">{c.name}</th><td><span className={`grade ${m.grades[c.id]}`}>{NAME[m.grades[c.id]!]}</span></td></tr>)}</tbody></table>
      <h2>Your three targets</h2>
      <ol>{m.targets.map((t, i) => <li key={i}>{t}</li>)}</ol>
      {last && <><h2>Your targets last time</h2><ol className="muted">{last.data.targets.filter(Boolean).map((t, i) => <li key={i}>{t}</li>)}</ol></>}
      <div className="row">
        {question && <a className="btn main" href={href('lab', question)}>Read the notes on this question</a>}
        {!question && book && <p className="muted">The notes on this question are in the paper pack{isRehearsal ? '' : ', in today’s essay notes'}.</p>}
        {book && !isRehearsal && <a className="btn" href={href('lab', 'ways', book)}>Ways to argue about this book</a>}
        <button type="button" className="btn" onClick={() => s.set<MarkData>('mark', rec.id, { ...m, editing: true })}>Change my marks</button>
      </div>
    </Page>
  );
}
