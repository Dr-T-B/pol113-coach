import { useRef, useEffect } from 'react';
import { checkId, daysBetween, EXAM_DATE, FIRST_DATE, homeDate, leftOver, longDay, nextStep, RULE_FROM, shortDay, stepId } from '../lib/rules.ts';
import { isDone, setDone } from '../lib/progress.ts';
import { href } from '../lib/route.ts';
import { useStore } from '../lib/store.ts';
import type { Day, MarkData, Pack, Step } from '../lib/types.ts';
import { useToday } from '../lib/useNow.ts';
import { hours, Page, plural, Rich } from '../ui/bits.tsx';

export function Today({ date }: { date?: string }) {
  const { pack } = useStore(), today = useToday();
  if (!pack) return null;
  const shown = date && (date === EXAM_DATE || pack.days.some(d => d.date === date)) ? date : homeDate(pack, today);
  const day = pack.days.find(d => d.date === shown);
  const left = daysBetween(today, EXAM_DATE);
  return (
    <Page title={longDay(shown)}>
      <Cover left={left} />
      <Days pack={pack} shown={shown} today={today} />
      <WhoSees />
      {today >= RULE_FROM && today <= EXAM_DATE && <p className="rule" role="note"><b>Only clean, unmarked copies of the two books go into the exam room.</b> No notes, no cards, no tabs and no phone at your desk.</p>}
      {day ? <DayPlan key={day.date} day={day} today={today} /> : <ExamDay pack={pack} today={today} />}
    </Page>
  );
}

/** Said once, on her first visit: what the parent account can see. */
function WhoSees() {
  const s = useStore();
  if (s.account?.role !== 'student' || isDone('note:parent')) return null;
  return <div className="note"><p><b>Who can see your work?</b> Your parent’s account shows which steps you’ve finished and how many attempts you’ve made. It never shows what you write, your marks or your targets.</p><button type="button" className="btn" onClick={() => setDone('note:parent', true)}>OK</button></div>;
}

function Cover({ left }: { left: number }) {
  return (
    <header className="cover">
      <p className="big" aria-hidden="true">{left > 0 ? left : left === 0 ? 'Today' : 'Done'}</p>
      <p>{left > 0 && <span className="sr">{left} </span>}{left > 0 ? <><b>{left === 1 ? 'day' : 'days'} to go.</b> Two essays, Thursday 7 January, 1pm to 4pm.</> : left === 0 ? <><b>1pm to 4pm.</b> Two essays, 90 minutes each. At 2:30, stop and change question.</> : <b>The exam is over. Well done.</b>}</p>
    </header>
  );
}

function Days({ pack, shown, today }: { pack: Pack; shown: string; today: string }) {
  const here = useRef<HTMLAnchorElement>(null);
  useEffect(() => { here.current?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [shown]);
  const dates = [...pack.days.map(d => d.date), EXAM_DATE];
  return (
    <nav className="days" aria-label="Days">
      {dates.map(d => {
        const day = pack.days.find(x => x.date === d), all = day && day.steps.every((_, i) => isDone(stepId(d, i)));
        return <a key={d} ref={d === shown ? here : undefined} href={href('day', d)} aria-current={d === shown ? 'page' : undefined} className={`${d === today ? 'today' : ''} ${all ? 'all' : ''}`}>
          {shortDay(d)}<span className="sr">{d === today ? ', today' : ''}{all ? ', finished' : ''}{d === EXAM_DATE ? ', exam' : ''}</span></a>;
      })}
    </nav>
  );
}

function DayPlan({ day, today }: { day: Day; today: string }) {
  const s = useStore();
  const next = nextStep(day, isDone), total = day.steps.reduce((n, x) => n + x.minutes, 0);
  const done = day.steps.filter((_, i) => isDone(stepId(day.date, i)));
  const leftMin = total - done.reduce((n, x) => n + x.minutes, 0);
  return (
    <>
      {today < FIRST_DATE && day.date === FIRST_DATE && <p className="note">Your first day is tomorrow. This is the plan.</p>}
      <p className="goal">{day.goal}</p>
      <p className="muted"><b>You need:</b> {day.need}</p>
      {day.content_note && <p className="note"><Rich text={day.content_note} /></p>}
      <Targets />
      {day.date === today && <Earlier today={today} />}
      <h2>{next < 0 ? 'Everything is done' : `${done.length} of ${day.steps.length} done`} <small>{next < 0 ? hours(total) : `${hours(leftMin)} left`}</small></h2>
      <ol className="steps">
        {day.steps.map((step, i) => <StepRow key={i} step={step} id={stepId(day.date, i)} isNext={i === next && day.date <= today} day={day} today={today} />)}
      </ol>
      <h2>Before you stop</h2>
      <ul className="checks">
        {day.self_check.map((t, i) => <li key={i}><label><input type="checkbox" checked={isDone(checkId(day.date, i))} onChange={e => setDone(checkId(day.date, i), e.target.checked)} /><span>{t}</span></label></li>)}
      </ul>
      {day.after && s.all('sitting').some(r => (r.data as { essay: string }).essay?.startsWith(day.date)) && <AfterRehearsal rows={day.after} />}
    </>
  );
}

export function AfterRehearsal({ rows }: { rows: { if: string; do: string }[] }) {
  return <section><h2>If this happened, do this</h2><dl className="pairs">{rows.map(r => <div key={r.if}><dt>{r.if}</dt><dd>{r.do}</dd></div>)}</dl></section>;
}

/** Steps she has not finished on earlier days, with a way back to each day. */
function Earlier({ today }: { today: string }) {
  const s = useStore(), days = s.account?.role === 'student' ? leftOver(s.pack!, today, isDone) : [];
  if (!days.length) return null;
  return (
    <section className="note" aria-labelledby="earlier"><p id="earlier"><b>Not finished from earlier days</b></p>
      <div className="row">{days.map(d => <a key={d.date} className="btn" href={href('day', d.date)}>{shortDay(d.date)}: {plural(d.steps, 'step')}, {hours(d.minutes)}</a>)}</div></section>
  );
}

/** The three targets from the last essay she marked. */
function Targets() {
  const last = useStore().all<MarkData>('mark').filter(m => m.data.done && m.data.targets.some(Boolean)).sort((a, b) => b.data.made.localeCompare(a.data.made))[0];
  if (!last) return null;
  return <section className="targets"><h2>Your three targets</h2><ol>{last.data.targets.filter(Boolean).map((t, i) => <li key={i}>{t}</li>)}</ol></section>;
}

function StepRow({ step, id, isNext, day, today }: { step: Step; id: string; isNext: boolean; day: Day; today: string }) {
  const { pack } = useStore(), done = isDone(id);
  const lesson = step.lesson && pack!.lessons.find(l => l.id === step.lesson);
  const title = lesson ? `Lesson ${lesson.n}. ${lesson.title}` : step.title!;
  const open = day.date <= today;
  const link = open ? actionFor(step, id) : null;
  const where = whereFor(step);
  return (
    <li className={`${isNext ? 'next' : ''} ${done ? 'done' : ''}`}>
      <div className="head">
        <label><input type="checkbox" checked={done} onChange={e => setDone(id, e.target.checked)} /><span>{title}</span></label>
        <span className="mins">[{step.minutes}<span className="sr"> minutes</span>]</span>
      </div>
      {where && <p className="where">{where}</p>}
      {step.detail && (typeof step.detail === 'string' ? <p>{step.detail}</p> : isNext ? <ul>{step.detail.map(t => <li key={t}>{t}</li>)}</ul> : <details><summary>What to do</summary><ul>{step.detail.map(t => <li key={t}>{t}</li>)}</ul></details>)}
      {link && <p><a className={`btn ${isNext ? 'main' : ''}`} href={link.to} {...(link.out ? { target: '_blank', rel: 'noreferrer' } : {})}>{link.text}</a></p>}
    </li>
  );
}
function actionFor(s: Step, id: string): { to: string; text: string; out?: boolean } | null {
  switch (s.type) {
    case 'lesson': return { to: href('lessons', s.lesson!), text: 'Open the lesson' };
    case 'check': return { to: href('recall'), text: 'Open today’s cards' };
    case 'findit': return { to: href('find', 'set', id), text: 'Start' };
    case 'plan': return { to: href('lab', s.questions![0]!), text: 'Open the question' };
    case 'planset': case 'quickplans': return { to: href('lab', 'set', id), text: 'Open the questions' };
    case 'recall': return { to: href('recall', 'set', id), text: 'Start' };
    case 'background': return s.url ? { to: s.url, text: 'Open the page', out: true } : null;
    case 'timed': case 'rehearsal': return { to: href('clock', id), text: 'Go to the exam clock' };
    case 'selfmark': return { to: s.essays!.length > 1 ? href('mark') : href('mark', s.essays![0]!), text: s.essays!.length > 1 ? 'Mark your essays' : 'Mark your essay' };
    default: return null;
  }
}
function whereFor(s: Step) {
  switch (s.type) {
    case 'check': return 'In each lesson, once you’ve had a go. Also in today’s answers file';
    case 'readanswers': return 'In today’s answers file';
    case 'findit': return 'With both books in front of you';
    case 'improve': case 'rewrite': return 'On paper';
    case 'timed': case 'rehearsal': return s.sealed ? 'By hand. Someone else has the sealed paper' : 'By hand';
    default: return null;
  }
}

function ExamDay({ pack, today }: { pack: Pack; today: string }) {
  const rows = pack.days.findLast(d => d.exam_day)?.exam_day ?? [];
  if (today > EXAM_DATE) return null;
  return <dl className="pairs times">{rows.map(([when, what]) => <div key={when}><dt>{when}</dt><dd>{what}</dd></div>)}</dl>;
}
