import { useState } from 'react';
import { isWritten, mapsWait, notesWait, type Wait } from '../lib/rules.ts';
import { isDone, tick } from '../lib/progress.ts';
import { href } from '../lib/route.ts';
import { newId, store, useStore } from '../lib/store.ts';
import type { AttemptData, Book, ClockData, MarkData, Question, Rec } from '../lib/types.ts';
import { BOOK, BookSwitch, Choice, Confirm, Field, Page, plural, Rich, useBook } from '../ui/bits.tsx';

const marksNow = () => store.all<MarkData>('mark').map(m => m.data);
const hasSitting = (essay: string) => store.all<ClockData>('sitting').some(r => r.data.essay === essay);
const attemptsAt = (q: string) => store.all<AttemptData>('attempt').filter(a => a.data.question === q).sort((a, b) => b.data.made.localeCompare(a.data.made));
const finished = (a: Rec<AttemptData>) => Boolean(a.data.shown);

export function Lab({ set }: { set?: string }) {
  const { pack } = useStore(), [book, setBook] = useBook();
  if (!pack) return null;
  if (set) {
    const match = /^u(\d+):(\d+)$/.exec(set);
    const step = match ? pack.units.find(u => u.index === Number(match[1]))?.steps[Number(match[2])] : undefined;
    if (step?.questions) return (
      <Page title={step.title!} intro="Finish one plan before you open the next.">
        <QuestionList list={pack.questions.filter(q => step.questions!.includes(q.id))} />
      </Page>);
  }
  const list = pack.questions.filter(q => q.book === book);
  const wait = mapsWait(pack, book, marksNow());
  return (
    <Page title="Question Lab" intro="Take a question apart and make a short plan. The notes open once you’ve made your own plan.">
      <BookSwitch value={book} onChange={setBook} />
      <h2>{pack.books[book].paper}: {BOOK[book].title}</h2>
      <QuestionList list={list} />
      <h2>Ways to argue about this book</h2>
      {wait ? <WaitNote wait={wait} what="These" /> : <p><a className="btn" href={href('lab', 'ways', book)}>Open {plural(pack.books[book].maps.length, 'line')} of argument</a></p>}
    </Page>
  );
}
function QuestionList({ list }: { list: Question[] }) {
  return <ul className="list questions">{list.map(q => {
    const n = attemptsAt(q.id).filter(finished).length;
    return <li key={q.id}><a className={`rowbtn ${q.book}`} href={href('lab', q.id)}><span>{q.wording}</span><span className="muted">{n ? `Planned ${n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`}` : 'Not planned yet'}</span></a></li>;
  })}</ul>;
}
function WaitNote({ wait, what }: { wait: NonNullable<Wait>; what: string }) {
  const s = useStore(), [asking, setAsking] = useState(false);
  const e = wait.essay;
  if (!isWritten(e, isDone(e.key), hasSitting(e.key))) return (
    <div className="note">
      <p>{what} open when you’ve written {e.title.toLowerCase()} and marked it yourself. If you’ve already written it, tick it on Plan.</p>
      <div className="row"><a className="btn" href={href('exam', e.key)}>Go to Exam</a><a className="btn" href={href()}>Go to Plan</a></div>
    </div>
  );
  return (
    <div className="note">
      <p>{what} open when you’ve marked {e.title.toLowerCase()} yourself. Marking first shows you more.</p>
      <div className="row"><a className="btn" href={href('mark', e.key)}>Mark it here</a>
        <button type="button" className="btn" onClick={() => setAsking(true)}>I’ve marked it on paper</button></div>
      {asking && <Confirm title="Have you written and marked it?" yes="Yes, open the notes" no="Not yet" onClose={() => setAsking(false)}
        onYes={() => s.set<MarkData>('mark', newId(), { essay: e.key, made: new Date().toISOString(), grades: {}, targets: [], done: true, paper: true })}>Once you’ve read the notes, you can’t mark {e.title.toLowerCase()} with fresh eyes.</Confirm>}
    </div>
  );
}

export function Ways({ book }: { book: Book }) {
  const { pack } = useStore();
  if (!pack) return null;
  const wait = mapsWait(pack, book, marksNow()), b = pack.books[book];
  return (
    <Page title="Ways to argue about this book" intro={wait ? undefined : 'Each of these could run through a whole essay. Choose one, change it or reject it. None of them is the right answer.'}>
      <p className={`facts ${book}`}>{BOOK[book].title}</p>
      {wait ? <WaitNote wait={wait} what="These" /> : b.maps.map(m => (
        <section key={m.id} className="way">
          <h2>{m.line}</h2>
          <p className="lead"><Rich text={m.claim} codes /></p>
          <ol>{m.steps.map(s => <li key={s.point}>{s.point.replace(/\.$/, '')} (<Rich text={s.cards.join(', ')} codes />).</li>)}</ol>
          <p><b>Someone might say:</b> <Rich text={m.objection} codes /></p>
          <p><b>A reply:</b> <Rich text={m.reply} codes /></p>
        </section>))}
    </Page>
  );
}

export function LabQuestion({ id }: { id: string }) {
  const s = useStore(), q = s.pack?.questions.find(x => x.id === id);
  const [again, setAgain] = useState(false);
  if (!s.pack) return null;
  if (!q) return <Page title="No question here"><p>There is no question here.</p><p><a className="btn" href={href('lab')}>Back to the questions</a></p></Page>;
  const list = attemptsAt(id), current = again ? undefined : list.find(a => !a.data.kept) ?? list[0];
  const older = list.filter(a => a !== current && (a.data.answer || a.data.points));
  return (
    <Page title="Plan an answer">
      <article className={`question ${q.book}`}>
        <p className="facts">{q.paper} <span className="mins">[{q.marks} marks]</span></p>
        <p className="wording">{q.wording}</p>
        <p className="muted">{q.label}</p>
      </article>
      {!current || !current.data.shown
        ? <Planning key={current?.id ?? 'new'} rec={current ?? null} q={q} onCreated={() => setAgain(false)} />
        : <><Yours a={current.data} /><Notes q={q} /><p><button type="button" className="btn" onClick={() => { setAgain(true); scrollTo(0, 0); }}>Plan it again</button></p></>}
      {older.length > 0 && <details className="older"><summary>Your other plans ({older.length})</summary>{older.map(a => <Yours key={a.id} a={a.data} />)}</details>}
    </Page>
  );
}

function Planning({ rec, q, onCreated }: { rec: Rec<AttemptData> | null; q: Question; onCreated: () => void }) {
  const [draftId] = useState(() => rec?.id ?? newId());
  const a: AttemptData = rec?.data ?? { question: q.id, made: new Date().toISOString(), answer: '', points: '', objection: '' };
  const [problem, setProblem] = useState('');
  const put = (p: Partial<AttemptData>) => {
    setProblem('');
    const prev = store.get<AttemptData>('attempt', draftId) ?? { question: q.id, made: new Date().toISOString(), answer: '', points: '', objection: '' };
    store.set<AttemptData>('attempt', draftId, { ...prev, ...p });
    if (!rec) onCreated();
  };
  const show = () => {
    if (!a.paper && !(a.answer.trim() && a.points.trim())) { setProblem('Write your one-sentence answer and at least one point first. If your plan is on paper, choose “On paper”.'); return; }
    put({ shown: true });
    tick(s => s.type === 'plan' && s.questions![0] === q.id);
    const step = (['planset', 'quickplans'] as const).flatMap(t => store.pack!.units.flatMap(u => u.steps.filter(x => x.type === t && x.questions!.includes(q.id))))[0];
    if (step && step.questions!.every(id => attemptsAt(id).some(finished))) tick(s => s === step);
    scrollTo({ top: 0 });
  };
  return (
    <section className="planning">
      <p className="muted">Keep both books closed. Write one sentence that answers the whole question, your points in order, and the best objection.</p>
      <Choice label="Where are you planning?" value={a.paper ? 'paper' : 'here'} onChange={v => put({ paper: v === 'paper' })} options={[{ value: 'here', label: 'Here' }, { value: 'paper', label: 'On paper' }]} />
      {!a.paper && <>
        <Field label="Your answer in one sentence" value={a.answer} onChange={v => put({ answer: v })} />
        <Field label="Your points, in order" hint="Put a name, place, date or number beside each one." rows={7} value={a.points} onChange={v => put({ points: v })} />
        <Field label="The best objection" hint="What would someone who disagrees say?" value={a.objection} onChange={v => put({ objection: v })} />
      </>}
      <p role="alert" className="problem">{problem}</p>
      <button type="button" className="btn main wide" onClick={show}>{a.paper ? 'My plan is written. Show the notes' : 'I’ve finished. Show the notes'}</button>
    </section>
  );
}
function Yours({ a }: { a: AttemptData }) {
  return (
    <section className="yours">
      <h2>Your plan{a.kept ? <small> Kept from your other device</small> : null}</h2>
      {a.paper && !a.answer && !a.points ? <p>On paper. Put it beside the notes below.</p> : <>
        <p className="pre"><b>Your answer:</b> {a.answer || 'Blank'}</p><p className="pre"><b>Your points:</b>{'\n'}{a.points || 'Blank'}</p><p className="pre"><b>The best objection:</b> {a.objection || 'Blank'}</p></>}
    </section>
  );
}

function Notes({ q }: { q: Question }) {
  const { pack } = useStore(), wait = notesWait(pack!, q, marksNow());
  if (wait) return (
    <section>
      <h2>Which jobs did your plan do?</h2>
      <p>{pack!.books[q.book].intro}</p>
      <dl className="parts">{pack!.books[q.book].parts.map(p => <div key={p.part}><dt>{p.part}</dt><dd><b>A strong answer:</b> {p.strong}</dd><dd><b>A common mistake:</b> {p.mistake}</dd></div>)}</dl>
      <WaitNote wait={wait} what="The full notes on this question" />
    </section>
  );
  return (
    <section className="notes">
      <h2>The jobs in this question</h2>
      <ol>{q.parts.map(p => <li key={p}><Rich text={p} codes /></li>)}</ol>
      <h2>The trap</h2>
      <p><Rich text={q.trap} codes /></p>
      <h2>What could go in it</h2>
      <p className="muted">These are ideas, not the only right answers. Look for something your plan missed, and something it does better.</p>
      <ul>{q.map.map(m => <li key={m}><Rich text={m} codes /></li>)}</ul>
      {q.ways.length > 0 && <><h2>{q.ways.length === 2 ? 'Two' : 'Three'} ways to argue it</h2><ul>{q.ways.map(w => <li key={w}><Rich text={w[0]!.toUpperCase() + w.slice(1)} codes /></li>)}</ul></>}
      <h2>The best objection</h2>
      <p><Rich text={q.objection} codes /></p>
      <details><summary>How to plan this one</summary><ul>{q.planning.map(p => <li key={p}><Rich text={p} codes /></li>)}</ul></details>
      <details><summary>What a First, a 2:1 and a 2:2 do with it</summary><dl className="parts"><div><dt>First</dt><dd>{q.bands.first}</dd></div><div><dt>2:1</dt><dd>{q.bands.two_one}</dd></div><div><dt>2:2</dt><dd>{q.bands.two_two}</dd></div></dl></details>
    </section>
  );
}
