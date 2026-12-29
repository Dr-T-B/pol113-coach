import { useState } from 'react';
import { lessonOpen, longDay, stepId } from '../lib/rules.ts';
import { isDone, setDone, tick } from '../lib/progress.ts';
import { href } from '../lib/route.ts';
import { store, useStore } from '../lib/store.ts';
import type { Lesson as LessonText, LessonData, Pack, Passage } from '../lib/types.ts';
import { useToday } from '../lib/useNow.ts';
import { BOOK, Choice, NotYet, Page, Rich } from '../ui/bits.tsx';

const stateOf = (id: string) => store.get<LessonData>('lesson', id);

export function Lessons() {
  const { pack } = useStore(), today = useToday();
  if (!pack) return null;
  if (!pack.more) return <NotYet title="Lessons" />;
  const days = [...new Set(pack.lessons.map(l => l.day))];
  return (
    <Page title="Lessons" intro="Eighteen lessons of 35 minutes. Each one opens on its day, because it builds on the day before.">
      {days.map(d => (
        <section key={d}>
          <h2>{longDay(d)}</h2>
          <ul className="list">{pack.lessons.filter(l => l.day === d).map(l => {
            const b = pack.more!.lessons[l.id]!.book, book = b === 'begum' || b === 'tharoor' ? b : '', s = stateOf(l.id), open = lessonOpen(l, today);
            const body = <><span>{l.n}. {l.title}</span><span className="muted">{!open ? 'Not open yet' : s?.done ? 'Finished' : s ? 'Started' : ''}</span></>;
            return <li key={l.id}>{open ? <a className={`rowbtn ${book}`} href={href('lessons', l.id)}>{body}</a> : <div className={`rowbtn shut ${book}`}>{body}</div>}</li>;
          })}</ul>
        </section>))}
    </Page>
  );
}

export function Lesson({ id }: { id: string }) {
  const { pack } = useStore(), today = useToday();
  const l = pack?.lessons.find(x => x.id === id);
  if (!pack) return null;
  if (!pack.more) return <NotYet title="Lesson" />;
  if (!l || !lessonOpen(l, today)) return <Page title="Not open yet"><p>{l ? `Lesson ${l.n} opens on ${longDay(l.day)}.` : 'There is no lesson here.'}</p><p><a className="btn" href={href('lessons')}>Back to the lessons</a></p></Page>;
  return <Open key={id} pack={pack} id={id} n={l.n} title={l.title} day={l.day} text={pack.more.lessons[id]!} />;
}

function Open({ pack, id, n, title, day, text: t }: { pack: Pack; id: string; n: number; title: string; day: string; text: LessonText }) {
  useStore();
  const d: LessonData = stateOf(id) ?? { recall: [], exit: [] }, [problem, setProblem] = useState('');
  const put = (p: Partial<LessonData>) => { setProblem(''); store.set<LessonData>('lesson', id, { ...(stateOf(id) ?? { recall: [], exit: [] }), ...p }); };
  const steps = pack.days.find(x => x.date === day)!.steps, mine = steps.findIndex(s => s.lesson === id);
  // The first lessons take apart the example question, so the two practice plans have to come first.
  const plans = steps.slice(0, mine).map((s, i) => ({ s, i })).filter(x => x.s.type === 'plan' && !isDone(stepId(day, x.i)));
  const name = `Lesson ${n}. ${title}`;
  if (plans.length) return (
    <Page title={name}>
      <div className="note"><p>Do {plans.length === 2 ? 'both practice plans' : 'the other practice plan'} first. {plans.length === 2 ? 'They show' : 'It shows'} where you’re starting from, and this lesson gives some of it away.</p>
        <div className="row">{plans.map(x => <a key={x.i} className="btn main" href={href('lab', x.s.questions![0]!)}>{x.s.title}</a>)}
          <button type="button" className="btn" onClick={() => plans.forEach(x => setDone(stepId(day, x.i), true))}>I’ve done {plans.length === 2 ? 'both' : 'it'} on paper</button></div></div>
    </Page>);
  const book = t.book === 'begum' || t.book === 'tharoor' ? t.book : null;
  const finish = () => {
    const left = [!d.recallShown && 'the recall questions', !d.taskShown && 'the task', !d.exitShown && 'the exit check'].filter(Boolean);
    if (left.length) { setProblem(`Still to do: ${left.join(', ')}.`); return; }
    put({ done: true }); tick(s => s.lesson === id);
  };
  const next = pack.lessons.find(l => l.n === n + 1 && l.day === day);
  const other = store.all<LessonData>('lesson').filter(r => r.data.kept && r.id.startsWith(id + '~'));
  return (
    <Page title={name}>
      {book && <p className={`facts ${book}`}>{BOOK[book].title}</p>}
      <p className="wording">{t.question}</p>
      {t.content_note && <p className="note"><Rich text={t.content_note} /></p>}
      <Part title="Recall" mins={t.recall.minutes}>
        <p><Rich text={t.recall.intro} /></p>
        <Ask questions={t.recall.prompts} answers={t.recall.answers} given={d.recall} paper={d.recallPaper} shown={d.recallShown} onChange={recall => put({ recall })} onPaper={recallPaper => put({ recallPaper })} onShow={() => put({ recallShown: true })} />
      </Part>
      {t.reading && <Part title="Priority reading" mins={t.reading.minutes}>
        <p>In your printed copy of <i>{book && BOOK[book].title}</i>, {t.chapter === '0' ? 'the Introduction' : `Chapter ${t.chapter}`}.</p>
        {t.reading.passages.map((p, i) => <Reading key={i} p={p} />)}
        {t.reading.optional && <Reading p={t.reading.optional} />}
      </Part>}
      {t.example && <Part title={t.example.title} mins={t.example.minutes}>
        <p><Rich text={t.example.intro} codes /></p>
        <div className="wide" role="region" aria-label={t.example.title} tabIndex={0}>
          <table className="example"><thead><tr>{t.example.header.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{t.example.rows.map((r, i) => <tr key={i}>{r.map((c, j) => j ? <td key={j}><Rich text={c} codes /></td> : <th key={j} scope="row"><Rich text={c} /></th>)}</tr>)}</tbody></table>
        </div>
        <p><Rich text={t.example.after} codes /></p>
      </Part>}
      <Part title="Teaching notes" mins={t.notes.minutes}>
        {t.notes.sections.map(s => <section key={s.heading}><h3>{s.heading}</h3>{s.paragraphs.map((p, i) => {
          const lead = s.heading.startsWith('Three pieces') ? /^(.{4,70}? \([A-Z0-9, ]+\))\. (.+)$/s.exec(p) : null;
          return <p key={i}>{lead ? <><strong><Rich text={lead[1]!} codes />.</strong> <Rich text={lead[2]!} codes /></> : <Rich text={p} codes />}</p>;
        })}</section>)}
      </Part>
      <Part title="Key terms"><dl className="pairs">{t.terms.map(x => <div key={x.term}><dt>{x.term}</dt><dd><Rich text={x.meaning} codes /></dd></div>)}</dl></Part>
      <Part title={`Task: ${t.task.title[0]!.toLowerCase()}${t.task.title.slice(1)}`} mins={t.task.minutes}>
        <ol>{t.task.instructions.map(x => <li key={x}><Rich text={x} codes /></li>)}</ol>
        {t.task.sample && <div className="sample"><p><b>The question:</b> {t.task.sample.question}</p>{t.task.sample.paragraphs.map((x, i) => <section key={i}><h3>Paragraph {'ABC'[i]}</h3><p>{x}</p></section>)}</div>}
        {d.taskShown ? <div className="answers"><h3>Check your work</h3><ul>{t.task.check.map(x => <li key={x}><Rich text={x} codes /></li>)}</ul></div>
          : <><p className="muted">Do this by hand, on paper.</p><button type="button" className="btn main" onClick={() => put({ taskShown: true })}>I’ve done it. Show me what to check</button></>}
      </Part>
      <Part title="Exit check" mins={t.exit.minutes}>
        {!d.exitShown && <p>With everything closed.</p>}
        <Ask questions={t.exit.questions} answers={t.exit.answers} given={d.exit} paper={d.exitPaper} shown={d.exitShown} onChange={exit => put({ exit })} onPaper={exitPaper => put({ exitPaper })} onShow={() => put({ exitShown: true })} />
      </Part>
      {other.length > 0 && <details className="older"><summary>Answers kept from another device ({other.length})</summary>{other.map(r => <ul key={r.id}>{[...r.data.recall, ...r.data.exit].filter(Boolean).map((x, i) => <li key={i}>{x}</li>)}</ul>)}</details>}
      <p role="alert" className="problem">{problem}</p>
      {d.done ? <div className="note"><p><b>Lesson {n} is finished.</b></p><div className="row">{next && <a className="btn main" href={href('lessons', next.id)}>Next: Lesson {next.n}</a>}<a className="btn" href={href()}>Back to Today</a></div></div>
        : <button type="button" className="btn main wide" onClick={finish}>Finish this lesson</button>}
    </Page>
  );
}
function Part({ title, mins, children }: { title: string; mins?: number; children: React.ReactNode }) {
  return <section className="part"><h2>{title}{mins !== undefined && <> <span className="mins">[{mins}<span className="sr"> minutes</span>]</span></>}</h2>{children}</section>;
}
const Reading = ({ p }: { p: Passage }) => <div className="reading"><p><b>{p.section}</b></p><p>Read from “{p.from} …” to “… {p.to}”</p><p><b>Look for:</b> <Rich text={p.look_for} codes /></p></div>;

function Ask({ questions, answers, given, paper, shown, onChange, onPaper, onShow }: { questions: string[]; answers: string[]; given: string[]; paper?: boolean; shown?: boolean; onChange: (g: string[]) => void; onPaper: (p: boolean) => void; onShow: () => void }) {
  const [problem, setProblem] = useState('');
  if (shown) return <ol className="answers">{questions.map((q, i) => <li key={q}><p>{q}</p>{given[i]?.trim() && !paper && <p className="yours"><b>You wrote:</b> {given[i]}</p>}<p><b>Answer:</b> <Rich text={answers[i]!} codes /></p></li>)}</ol>;
  const show = () => { if (!paper && questions.some((_, i) => !given[i]?.trim())) setProblem('Answer every question first. If you don’t know one, write a question mark.'); else onShow(); };
  return (
    <>
      <Choice label="Where are you answering?" value={paper ? 'paper' : 'here'} onChange={v => { setProblem(''); onPaper(v === 'paper'); }} options={[{ value: 'here', label: 'Here' }, { value: 'paper', label: 'On paper' }]} />
      <ol className="quiz">{questions.map((q, i) => <li key={q}>{paper ? q : <label>{q}<textarea rows={2} value={given[i] ?? ''} onChange={e => { setProblem(''); onChange(questions.map((_, j) => j === i ? e.target.value : given[j] ?? '')); }} /></label>}</li>)}</ol>
      <p role="alert" className="problem">{problem}</p>
      <button type="button" className="btn main" onClick={show}>{paper ? 'I’ve written them down. Show the answers' : 'Show the answers'}</button>
    </>
  );
}
