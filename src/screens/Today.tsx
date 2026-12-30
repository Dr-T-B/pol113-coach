import { useEffect, useRef } from 'react';
import { checkId, homeUnit, leftOver, nextStep, stepId } from '../lib/rules.ts';
import { isDone, setDone } from '../lib/progress.ts';
import { href } from '../lib/route.ts';
import { useStore } from '../lib/store.ts';
import type { MarkData, Pack, Step, Unit } from '../lib/types.ts';
import { Page, plural, Rich } from '../ui/bits.tsx';

export function Today({ unit: requested }: { unit?: number }) {
  const { pack } = useStore();
  if (!pack) return null;
  const active = requested && pack.units.some(u => u.index === requested) ? requested : homeUnit(pack, isDone);
  const unit = pack.units.find(u => u.index === active) ?? pack.units[0]!;
  const totalSteps = pack.units.reduce((n, u) => n + u.steps.length, 0);
  const totalDone = pack.units.reduce((n, u) => n + u.steps.filter((_, i) => isDone(stepId(u.index, i))).length, 0);
  return (
    <Page title={unit.title}>
      <Cover done={totalDone} total={totalSteps} />
      <Units pack={pack} shown={unit.index} />
      <WhoSees />
      <p className="rule" role="note"><b>Only clean, unmarked copies of the two books go into the exam room.</b> No notes, no cards, no tabs and no phone at your desk.</p>
      <UnitPlan key={unit.index} unit={unit} />
    </Page>
  );
}

/** Said once, on her first visit: what the parent account can see. */
function WhoSees() {
  const s = useStore();
  if (s.account?.role !== 'student' || isDone('note:parent')) return null;
  return <div className="note"><p><b>Who can see your work?</b> Your parent’s account shows which steps you’ve finished and how many attempts you’ve made. It never shows what you write, your marks or your targets.</p><button type="button" className="btn" onClick={() => setDone('note:parent', true)}>OK</button></div>;
}

function Cover({ done, total }: { done: number; total: number }) {
  return (
    <header className="cover">
      <p className="big" aria-hidden="true">{done}/{total}</p>
      <p><b>{done} of {total} steps done</b> across all 8 units. Work through each unit at your own pace.</p>
    </header>
  );
}

function Units({ pack, shown }: { pack: Pack; shown: number }) {
  const here = useRef<HTMLAnchorElement>(null);
  useEffect(() => { here.current?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [shown]);
  return (
    <nav className="days" aria-label="Units">
      {pack.units.map(u => {
        const all = u.steps.every((_, i) => isDone(stepId(u.index, i)));
        return (
          <a key={u.index} ref={u.index === shown ? here : undefined} href={href('unit', String(u.index))} aria-current={u.index === shown ? 'page' : undefined} className={all ? 'all' : ''}>
            {u.title}<span className="sr">{all ? ', finished' : ''}</span>
          </a>
        );
      })}
    </nav>
  );
}

function UnitPlan({ unit }: { unit: Unit }) {
  const s = useStore();
  const next = nextStep(unit, isDone);
  const done = unit.steps.filter((_, i) => isDone(stepId(unit.index, i)));
  return (
    <>
      <p className="goal">{unit.goal}</p>
      <p className="muted"><b>You need:</b> {unit.need}</p>
      {unit.content_note && <p className="note"><Rich text={unit.content_note} /></p>}
      <Targets />
      <Earlier activeUnit={unit.index} />
      <h2>{next < 0 ? 'Everything is done' : `${done.length} of ${unit.steps.length} done`}</h2>
      <ol className="steps">
        {unit.steps.map((step, i) => <StepRow key={i} step={step} id={stepId(unit.index, i)} isNext={i === next} />)}
      </ol>
      <h2>Before you stop</h2>
      <ul className="checks">
        {unit.self_check.map((t, i) => <li key={i}><label><input type="checkbox" checked={isDone(checkId(unit.index, i))} onChange={e => setDone(checkId(unit.index, i), e.target.checked)} /><span>{t}</span></label></li>)}
      </ul>
      {unit.after && s.all('sitting').some(r => {
        const essay = (r.data as { essay?: string | null }).essay;
        return essay?.startsWith(`u${unit.index}:`);
      }) && <AfterRehearsal rows={unit.after} />}
    </>
  );
}

export function AfterRehearsal({ rows }: { rows: { if: string; do: string }[] }) {
  return <section><h2>If this happened, do this</h2><dl className="pairs">{rows.map(r => <div key={r.if}><dt>{r.if}</dt><dd>{r.do}</dd></div>)}</dl></section>;
}

/** Steps not yet finished in earlier units, with a way back to each unit. */
function Earlier({ activeUnit }: { activeUnit: number }) {
  const s = useStore(), units = s.account?.role === 'student' ? leftOver(s.pack!, activeUnit, isDone) : [];
  if (!units.length) return null;
  return (
    <section className="note" aria-labelledby="earlier"><p id="earlier"><b>Not finished from earlier units</b></p>
      <div className="row">{units.map(u => <a key={u.unit.index} className="btn" href={href('unit', String(u.unit.index))}>{u.unit.title}: {plural(u.steps, 'step')}</a>)}</div></section>
  );
}

/** The three targets from the last essay she marked. */
function Targets() {
  const last = useStore().all<MarkData>('mark').filter(m => m.data.done && m.data.targets.some(Boolean)).sort((a, b) => b.data.made.localeCompare(a.data.made))[0];
  if (!last) return null;
  return <section className="targets"><h2>Your three targets</h2><ol>{last.data.targets.filter(Boolean).map((t, i) => <li key={i}>{t}</li>)}</ol></section>;
}

function StepRow({ step, id, isNext }: { step: Step; id: string; isNext: boolean }) {
  const { pack } = useStore(), done = isDone(id);
  const lesson = step.lesson && pack!.lessons.find(l => l.id === step.lesson);
  const title = lesson ? `Lesson ${lesson.n}. ${lesson.title}` : step.title!;
  const link = actionFor(step, id);
  const where = whereFor(step);
  return (
    <li className={`${isNext ? 'next' : ''} ${done ? 'done' : ''}`}>
      <div className="head">
        <label><input type="checkbox" checked={done} onChange={e => setDone(id, e.target.checked)} /><span>{title}</span></label>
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
    case 'check': return { to: href('recall'), text: 'Open Recall' };
    case 'findit': return { to: href('find', 'set', id), text: 'Start' };
    case 'plan': return { to: href('lab', s.questions![0]!), text: 'Open the question' };
    case 'planset': case 'quickplans': return { to: href('lab', 'set', id), text: 'Open the questions' };
    case 'recall': return { to: href('recall', 'set', id), text: 'Start' };
    case 'background': return s.url ? { to: s.url, text: 'Open the page', out: true } : null;
    case 'timed': case 'rehearsal': return { to: href('exam', id), text: 'Go to Exam' };
    case 'selfmark': return { to: s.essays!.length > 1 ? href('mark') : href('mark', s.essays![0]!), text: s.essays!.length > 1 ? 'Mark your essays' : 'Mark your essay' };
    default: return null;
  }
}
function whereFor(s: Step) {
  switch (s.type) {
    case 'check': return 'In each lesson, once you’ve had a go. Also in the answers file';
    case 'readanswers': return 'In the answers file';
    case 'findit': return 'With both books in front of you';
    case 'improve': case 'rewrite': return 'On paper';
    case 'timed': case 'rehearsal': return s.sealed ? 'By hand. Someone else has the sealed paper' : 'By hand';
    default: return null;
  }
}
