import { useEffect, useState } from 'react';
import { examStages, LOOKS, type ExamStage } from '../lib/rules.ts';
import { tick } from '../lib/progress.ts';
import { href } from '../lib/route.ts';
import { allowSound, chime, stayAwake } from '../lib/signal.ts';
import { newId, store, useStore } from '../lib/store.ts';
import type { ClockData, Essay } from '../lib/types.ts';
import { BOOK, Choice, Confirm, Page } from '../ui/bits.tsx';
import { AfterRehearsal } from './Today.tsx';

export const runningClock = () => { const c = store.get<ClockData>('clock', 'now'); return c && !c.ended ? c : null; };
const NAMES = { plan: 'Plan', write: 'Write', check: 'Check' } as const;
const WHAT = {
  plan: 'Books closed. Number the jobs in the question, then put your evidence in order.',
  write: 'By hand. Mark anything you want to look up and keep going.',
  check: 'Look up what you marked. Then read the first sentence of each paragraph.',
} as const;

function endClock(clock: ClockData, when: number, completed: boolean) {
  if (runningClock()?.start !== clock.start) return;
  const done: ClockData = { ...clock, ended: when, completed };
  store.set('clock', 'now', done);
  if (completed) {
    store.set('sitting', newId(), done);
    if (clock.essay) tick(s => s.essay === clock.essay || Boolean(s.type === 'rehearsal' && s.essays?.includes(clock.essay!)));
  }
  void store.flush();
}

export function Clock({ step }: { step?: string }) {
  const s = useStore(), clock = s.get<ClockData>('clock', 'now');
  if (!s.pack) return null;
  if (clock && !clock.ended) return <Running key={clock.start} clock={clock} />;
  if (clock?.ended && !clock.closed) return <Finished clock={clock} />;
  return <Ready step={step} />;
}

function Ready({ step }: { step?: string }) {
  const { pack } = useStore();
  const match = step ? /^u(\d+):(\d+)$/.exec(step) : null;
  const unit = match ? pack!.units.find(u => u.index === Number(match[1])) : undefined;
  const planned = unit && match ? unit.steps[Number(match[2])] : undefined;
  const [mode, setMode] = useState<ClockData['mode']>(planned?.type === 'rehearsal' ? 'full' : 'one');
  const [pick, setPick] = useState('');
  const isPlanned = planned && (planned.type === 'rehearsal') === (mode === 'full');
  const essay: Essay | undefined = isPlanned ? pack!.essays.find(e => e.key === (planned.essay ?? planned.essays![0])) : undefined;
  const sealed = isPlanned && planned.sealed;
  const start = () => {
    allowSound(); chime(1);
    store.set<ClockData>('clock', 'now', {
      mode, start: Date.now(), stage: 0,
      essay: essay ? essay.key : null,
      question: isPlanned ? planned.questions?.[0] ?? null : mode === 'one' ? pick || null : null,
      looks: [[], []],
    });
    void store.flush();
  };
  return (
    <Page title="Exam sitting" intro="Write by hand, as you will in the exam. Move through each stage when you are ready.">
      <Choice label="What are you sitting?" value={mode} onChange={setMode} options={[{ value: 'one', label: 'One essay' }, { value: 'full', label: 'Full two-essay paper' }]} />
      {isPlanned ? <div className="note"><p><b>{planned.title}.</b> {sealed ? <>Ask for the sealed {mode === 'full' ? 'paper' : 'question'} when you begin. It isn’t in this app.</> : <>The question appears when you begin.</>}</p></div>
        : mode === 'one' && <p className="field"><label htmlFor="pick">Question</label><select id="pick" value={pick} onChange={e => setPick(e.target.value)}>
          <option value="">My own question, on paper</option>
          {(['begum', 'tharoor'] as const).map(b => <optgroup key={b} label={BOOK[b].title}>{pack!.questions.filter(q => q.book === b).map(q => <option key={q.id} value={q.id}>{q.wording}</option>)}</optgroup>)}
        </select></p>}
      <h2>Stages</h2>
      <Rail list={examStages(mode)} at={-1} />
      <p className="muted">You may open {mode === 'full' ? 'each book' : 'the book'} three times during {mode === 'full' ? 'each' : 'the'} check stage.</p>
      <h2>On your desk</h2>
      <p>{mode === 'full' ? 'Clean copies of both books' : 'A clean copy of the book'}, lined paper and two pens. Nothing else.</p>
      <SoundTest />
      <p><button type="button" className="btn main wide" onClick={start}>Start sitting</button></p>
    </Page>
  );
}

/** Lets her check the volume without starting a sitting. */
function SoundTest() {
  const [played, setPlayed] = useState(false);
  return <p className="sound"><button type="button" className="btn" onClick={() => { allowSound(); chime(2); setPlayed(true); }}>Test the sound</button> <span role="status">{played && 'It played two notes. If you didn’t hear them, turn up the volume.'}</span></p>;
}

function Rail({ list, at }: { list: ExamStage[]; at: number }) {
  return (
    <ol className="rail">
      {list.map((x, i) => (
        <li key={`${x.essay}-${x.name}`} className={`${x.name} ${i === at ? 'on' : ''} ${at > i ? 'past' : ''}`} aria-current={i === at ? 'step' : undefined}>
          <span>{NAMES[x.name]}{list.length > 3 && ` essay ${x.essay + 1}`}{i === 3 && <b className="stop"> Midpoint changeover</b>}</span>
        </li>))}
      <li className="end"><span><b>Finished</b></span></li>
    </ol>
  );
}

function Running({ clock }: { clock: ClockData }) {
  const { pack } = useStore(), list = examStages(clock.mode), at = Math.min(clock.stage ?? 0, list.length - 1), stage = list[at]!;
  const [asking, setAsking] = useState(false);
  useEffect(stayAwake, []);
  useEffect(() => {
    allowSound(); addEventListener('click', allowSound); addEventListener('keydown', allowSound);
    return () => { removeEventListener('click', allowSound); removeEventListener('keydown', allowSound); };
  }, []);
  useEffect(() => { document.title = 'Exam sitting in progress. POL113 Coach'; }, []);
  const q = clock.question && pack!.questions.find(x => x.id === clock.question);
  const change = at === 3;
  const sealed = !clock.question && clock.essay;
  const lastStage = at === list.length - 1;
  const advance = () => {
    allowSound();
    if (lastStage) { chime(4); endClock(clock, Date.now(), true); }
    else { chime(at + 1 === 3 ? 4 : 2); store.set<ClockData>('clock', 'now', { ...clock, stage: at + 1 }); }
  };
  return (
    <main id="main" className={`exam ${stage.name}`}>
      <div className="face">
        <h1 aria-live="assertive">{change ? 'Midpoint changeover — Plan essay 2' : `${NAMES[stage.name]}${list.length > 3 ? ` essay ${stage.essay + 1}` : ''}`}</h1>
        <p className="what">{change ? 'Leave the first essay as it is, even in the middle of a sentence. Plan the second one now.' : WHAT[stage.name]}</p>
        {sealed && at === 0 && <p className="ask"><b>Ask for the sealed {clock.mode === 'full' ? 'paper' : 'question'} now.</b></p>}
        {q && <p className="wording">{q.wording}</p>}
        {stage.name === 'check' && <Looks clock={clock} essay={stage.essay} />}
        <p><button type="button" className="btn main wide" onClick={advance}>{lastStage ? 'Finish sitting' : 'Next stage'}</button></p>
      </div>
      <div className="side">
        <Rail list={list} at={at} />
        <p><button type="button" className="btn quiet" onClick={() => setAsking(true)}>Stop sitting</button></p>
      </div>
      {asking && <Confirm title="Stop sitting?" yes="Stop it" no="Keep going" onYes={() => endClock(clock, Date.now(), false)} onClose={() => setAsking(false)}>
        If you stop now, this sitting will not be recorded as finished.
      </Confirm>}
    </main>
  );
}

function Looks({ clock, essay }: { clock: ClockData; essay: 0 | 1 }) {
  const used = clock.looks[essay] ?? [];
  const go = () => {
    const looks = [0, 1].map(e => [...(clock.looks[e] ?? []), ...(e === essay ? [Date.now()] : [])]);
    store.set<ClockData>('clock', 'now', { ...clock, looks });
  };
  return (
    <div className="looks">
      {used.length < LOOKS ? <button type="button" className="btn main" onClick={go}>Open the book ({LOOKS - used.length} left)</button>
        : <p><b>Book closed.</b> You’ve used all three look-ups.</p>}
    </div>
  );
}

function Finished({ clock }: { clock: ClockData }) {
  const { pack } = useStore(), full = Boolean(clock.completed);
  const essay = clock.essay ? pack!.essays.find(e => e.key === clock.essay) : undefined;
  const after = clock.mode === 'full' && essay ? pack!.units.find(u => essay.key.startsWith(`u${u.index}:`))?.after : null;
  const used = clock.looks.slice(0, clock.mode === 'full' ? 2 : 1).map(l => l.length);
  return (
    <Page title={full ? 'Sitting complete' : 'Sitting stopped'}>
      <p>Look-ups used: {used.length === 2 ? `${used[0]} in the first essay and ${used[1]} in the second` : used[0]}. The limit is three for each essay.</p>
      {clock.mode === 'full' ? <><p className="lead">Put both essays aside before you mark them.</p>{after && <AfterRehearsal rows={after} />}<p><a className="btn main" href={href()}>Back to Plan</a></p></>
        : <><p className="lead">Take a short break away from your desk, then mark your own essay.</p>
          <div className="row"><a className="btn main" href={essay ? href('mark', essay.key) : href('mark')}>Mark my essay</a><a className="btn" href={href()}>Back to Plan</a></div></>}
      <p><button type="button" className="link" onClick={() => store.set<ClockData>('clock', 'now', { ...clock, closed: true })}>Start another sitting</button></p>
    </Page>
  );
}
