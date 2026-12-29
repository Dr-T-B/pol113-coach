import { useEffect, useRef, useState } from 'react';
import { canSeeQuestion, canUseOnePm, countdown, LOOK_MS, LOOKS, onePm, stageAt, stages, timeOf, type Stage } from '../lib/rules.ts';
import { tick } from '../lib/progress.ts';
import { go, href } from '../lib/route.ts';
import { allowSound, chime, stayAwake, useSignal } from '../lib/signal.ts';
import { newId, store, useStore } from '../lib/store.ts';
import type { ClockData, Essay } from '../lib/types.ts';
import { useNow, useToday } from '../lib/useNow.ts';
import { BOOK, Choice, Confirm, Page } from '../ui/bits.tsx';
import { AfterRehearsal } from './Today.tsx';

export const runningClock = () => { const c = store.get<ClockData>('clock', 'now'); return c && !c.ended ? c : null; };
const NAMES = { plan: 'Plan', write: 'Write', check: 'Check' } as const;
const WHAT = {
  plan: 'Books closed. Number the jobs in the question, then put your evidence in order.',
  write: 'By hand. Mark anything you want to look up and keep going.',
  check: 'Look up what you marked. Then read the first sentence of each paragraph.',
} as const;

/** Ends the clock once, however many places notice that it is over. */
function endClock(clock: ClockData, when: number, full: boolean) {
  if (runningClock()?.start !== clock.start) return;
  const done = { ...clock, ended: when };
  store.set('clock', 'now', done);
  if (when > clock.start) {
    store.set('sitting', newId(), done);
    if (full && clock.essay) tick(s => s.essay === clock.essay || Boolean(s.type === 'rehearsal' && s.essays?.includes(clock.essay!)));
  }
  void store.flush();
}

/** Watches the running clock from every screen, so that each change of stage is heard even when she has left the clock. */
export function ClockWatch({ clock, here }: { clock: ClockData; here: boolean }) {
  const now = useNow(250), list = stages(clock.mode, clock.start), at = stageAt(list, now), stage = list[at], waiting = now < clock.start;
  const look = stage?.name === 'check' ? clock.looks[stage.essay]?.at(-1) : undefined, open = look !== undefined && now - look < LOOK_MS;
  const seen = useRef({ at, waiting, open });
  useEffect(stayAwake, []);
  useEffect(() => {
    // After a reload the browser blocks sound until she clicks or presses a key. Any click or key will do.
    allowSound(); addEventListener('click', allowSound); addEventListener('keydown', allowSound);
    return () => { removeEventListener('click', allowSound); removeEventListener('keydown', allowSound); };
  }, []);
  useEffect(() => {
    const was = seen.current; seen.current = { at, waiting, open };
    if (was.at !== at) chime(at === 3 || at === -1 ? 4 : 2);
    else if (was.waiting && !waiting) chime(2);
    else if (was.open && !open) chime(1);
    if (at !== -1) return;
    const end = list.at(-1)!.to;
    endClock(clock, end, true);
    // Pens down, wherever she is. An old clock found later is closed quietly.
    if (!here && now - end < 60_000) go('clock');
  }, [at, waiting, open]);
  return null;
}

export function Clock({ step }: { step?: string }) {
  const s = useStore(), clock = s.get<ClockData>('clock', 'now');
  if (!s.pack) return null;
  if (clock && !clock.ended) return <Running key={clock.start} clock={clock} />;
  // The closing screen stays for an hour, or until she sets another clock.
  if (clock?.ended && !clock.closed && clock.ended > clock.start && Date.now() - clock.ended < 3_600_000) return <Finished clock={clock} />;
  return <Ready step={step} />;
}

function Ready({ step }: { step?: string }) {
  const { pack } = useStore(), today = useToday(), now = useNow(15_000);
  const day = pack!.days.find(d => d.date === (step?.split(':')[0] ?? today));
  const i = step ? Number(step.split(':')[1]) : day?.steps.findIndex(x => x.type === 'timed' || x.type === 'rehearsal') ?? -1;
  const planned = day && day.date <= today && i >= 0 ? day.steps[i] : undefined;
  const [mode, setMode] = useState<ClockData['mode']>(planned?.type === 'rehearsal' ? 'full' : 'one');
  const [pick, setPick] = useState('');
  const isPlanned = planned && (planned.type === 'rehearsal') === (mode === 'full');
  const essay: Essay | undefined = isPlanned ? pack!.essays.find(e => e.key === (planned.essay ?? planned.essays![0])) : undefined;
  const sealed = isPlanned && planned.sealed;
  const start = (at: number) => {
    allowSound(); if (at <= Date.now()) chime(1);
    store.set<ClockData>('clock', 'now', { mode, start: at, essay: essay ? essay.key : null, question: isPlanned ? planned.questions?.[0] ?? null : mode === 'one' ? pick || null : null, looks: [[], []] });
    void store.flush();
  };
  const [when, setWhen] = useState<'now' | 'one'>(planned && day!.date === today && canUseOnePm(now) ? 'one' : 'now');
  const atOne = when === 'one' && canUseOnePm(now), begin = atOne ? onePm(today) : now;
  return (
    <Page title="Exam clock" intro="Write by hand, as you will on the day. The clock keeps the right time even if the screen locks.">
      <Choice label="What are you sitting?" value={mode} onChange={setMode} options={[{ value: 'one', label: 'One essay, 90 minutes' }, { value: 'full', label: 'Full paper, 3 hours' }]} />
      {isPlanned ? <div className="note"><p><b>{planned.title}.</b> {sealed ? <>Ask for the sealed {mode === 'full' ? 'paper' : 'question'} when the clock starts. It isn’t in this app.</> : <>The question appears when the clock starts.</>}</p></div>
        : mode === 'one' && <p className="field"><label htmlFor="pick">Question</label><select id="pick" value={pick} onChange={e => setPick(e.target.value)}>
          <option value="">My own question, on paper</option>
          {(['begum', 'tharoor'] as const).map(b => <optgroup key={b} label={BOOK[b].title}>{pack!.questions.filter(q => q.book === b && canSeeQuestion(q, today)).map(q => <option key={q.id} value={q.id}>{q.wording}</option>)}</optgroup>)}
        </select></p>}
      <h2>Your timing</h2>
      {canUseOnePm(now) && <Choice label="Start" hideLabel value={when} onChange={setWhen} options={[{ value: 'one', label: now < onePm(today) ? 'Start at 1:00pm' : 'Started at 1:00pm' }, { value: 'now', label: 'Start now' }]} />}
      <Rail list={stages(mode, begin)} now={0} />
      <p className="muted">You may open {mode === 'full' ? 'each book' : 'the book'} three times, for up to 90 seconds each time, in the last ten minutes of {mode === 'full' ? 'each essay' : 'the essay'}.</p>
      <h2>On your desk</h2>
      <p>{mode === 'full' ? 'Clean copies of both books' : 'A clean copy of the book'}, lined paper and two pens. Nothing else. Stand this screen where you can see it but can’t reach it.</p>
      <SoundTest />
      <p><button type="button" className="btn main wide" onClick={() => start(atOne ? onePm(today) : Date.now())}>{atOne && now < onePm(today) ? 'Set the clock for 1:00pm' : 'Start the clock'}</button></p>
    </Page>
  );
}

/** Lets her check the volume without starting a clock, which would count as a sitting. */
function SoundTest() {
  const [played, setPlayed] = useState(false);
  return <p className="sound"><button type="button" className="btn" onClick={() => { allowSound(); chime(2); setPlayed(true); }}>Test the sound</button> <span role="status">{played && 'It played two notes. If you didn’t hear them, turn up the volume.'}</span></p>;
}

function Rail({ list, now }: { list: Stage[]; now: number }) {
  const at = now ? stageAt(list, now) : -1;
  return (
    <ol className="rail">
      {list.map((x, i) => (
        <li key={x.from} className={`${x.name} ${i === at ? 'on' : ''} ${now >= x.to ? 'past' : ''}`} aria-current={i === at ? 'step' : undefined}>
          <span className="t">{timeOf(x.from)}</span><span>{NAMES[x.name]}{list.length > 3 && ` essay ${x.essay + 1}`}{i === 3 && <b className="stop"> Stop. Change question</b>}</span>
        </li>))}
      <li className="end"><span className="t">{timeOf(list.at(-1)!.to)}</span><span><b>Pens down</b></span></li>
    </ol>
  );
}

function Running({ clock }: { clock: ClockData }) {
  const { pack } = useStore(), now = useNow(250), list = stages(clock.mode, clock.start), at = stageAt(list, now), stage = list[at];
  const { awake } = useSignal(), [asking, setAsking] = useState(false);
  const waiting = now < clock.start;
  useEffect(() => { document.title = 'Exam clock running. POL113 Coach'; }, []);
  if (!stage) return null;
  const q = clock.question && pack!.questions.find(x => x.id === clock.question);
  const fresh = !waiting && at > 0 && now - stage.from < 45_000;
  const change = at === 3 && now - stage.from < 90_000;
  const left = waiting ? clock.start - now : stage.to - now;
  const sealed = !clock.question && clock.essay;
  return (
    <main id="main" className={`exam ${waiting ? 'waiting' : stage.name} ${fresh ? 'fresh' : ''} ${!waiting && left < 5 * 60_000 && stage.name !== 'plan' ? 'last' : ''}`}>
      <div className="face">
        <h1 aria-live="assertive">{waiting ? 'Starts at ' + timeOf(clock.start) : change ? 'Stop. Change question' : `${NAMES[stage.name]}${list.length > 3 ? ` essay ${stage.essay + 1}` : ''}`}</h1>
        <p className="digits" role="timer" aria-label={waiting ? 'Time until the start' : 'Time left in this stage'}>{[...countdown(left)].map((c, i) => <span key={i} className={c === ':' ? 'colon' : ''}>{c}</span>)}</p>
        <p className="until">{waiting ? 'Clear your desk.' : <>until <b>{timeOf(stage.to)}</b>. It’s {timeOf(now)}.</>}</p>
        {!waiting && <p className="what">{change ? 'Leave the first essay as it is, even in the middle of a sentence. Plan the second one now.' : WHAT[stage.name]}</p>}
        {!waiting && sealed && at === 0 && <p className="ask"><b>Ask for the sealed {clock.mode === 'full' ? 'paper' : 'question'} now.</b></p>}
        {!waiting && q && <p className="wording">{q.wording}</p>}
        {!waiting && stage.name === 'check' && <Looks clock={clock} essay={stage.essay} now={now} />}
      </div>
      <div className="side">
        <Rail list={list} now={waiting ? 0 : now} />
        <SoundOff />
        {!awake && <p className="muted">This device may lock its screen. The clock will still be right when you wake it, but it can’t make a sound while it’s locked.</p>}
        <p><button type="button" className="btn quiet" onClick={() => setAsking(true)}>{waiting ? 'Cancel' : 'Stop the clock'}</button></p>
      </div>
      {asking && <Confirm title={waiting ? 'Cancel this start?' : 'Stop the clock?'} yes={waiting ? 'Cancel it' : 'Stop it'} no="Keep going" onYes={() => endClock(clock, Date.now(), false)} onClose={() => setAsking(false)}>
        {waiting ? 'You can set it again at any time.' : 'You can’t restart from here. In the exam there is no pause, so keep going if you can.'}</Confirm>}
    </main>
  );
}

/** Shown when the clock can't be heard, which is what happens after the page is reloaded. */
function SoundOff() {
  const { sound } = useSignal(), [sure, setSure] = useState(false);
  // The sound takes a moment to start, so wait before saying that it hasn't.
  useEffect(() => { if (sound) { setSure(false); return; } const t = setTimeout(() => setSure(true), 1000); return () => clearTimeout(t); }, [sound]);
  if (sound || !sure) return null;
  return <div className="soundoff" role="status"><p><b>The sound is off.</b> The clock is right, but you won’t hear it.</p><p><button type="button" className="btn main" onClick={() => { allowSound(); chime(1); }}>Turn the sound on</button></p></div>;
}

function Looks({ clock, essay, now }: { clock: ClockData; essay: 0 | 1; now: number }) {
  const used = clock.looks[essay] ?? [], last = used.at(-1), open = last !== undefined && now - last < LOOK_MS;
  const go = () => { const looks = [0, 1].map(e => [...(clock.looks[e] ?? []), ...(e === essay ? [Date.now()] : [])]); store.set<ClockData>('clock', 'now', { ...clock, looks }); };
  return (
    <div className="looks">
      {open ? <p><b>Book open: {countdown(last + LOOK_MS - now)}</b><br />Look-up {used.length} of {LOOKS}</p>
        : used.length < LOOKS ? <button type="button" className="btn main" onClick={go}>Open the book ({LOOKS - used.length} left)</button>
          : <p><b>Book closed.</b> You’ve used all three look-ups.</p>}
    </div>
  );
}

function Finished({ clock }: { clock: ClockData }) {
  const { pack } = useStore(), full = clock.ended! >= stages(clock.mode, clock.start).at(-1)!.to;
  const essay = clock.essay ? pack!.essays.find(e => e.key === clock.essay) : undefined, after = clock.mode === 'full' && essay ? pack!.days.find(d => d.date === essay.sat)?.after : null;
  const used = clock.looks.slice(0, clock.mode === 'full' ? 2 : 1).map(l => l.length);
  return (
    <Page title={full ? 'Pens down' : 'Clock stopped'} intro={full ? undefined : `You wrote for ${Math.round((clock.ended! - clock.start) / 60_000)} minutes.`}>
      <p>Look-ups used: {used.length === 2 ? `${used[0]} in the first essay and ${used[1]} in the second` : used[0]}. The limit is three for each essay.</p>
      {clock.mode === 'full' ? <><p className="lead">Put both essays away until tomorrow.</p>{after && <AfterRehearsal rows={after} />}<p><a className="btn main" href={href()}>Back to Today</a></p></>
        : <><p className="lead">Take fifteen minutes away from your desk. Then mark your own essay.</p>
          <div className="row"><a className="btn main" href={essay ? href('mark', essay.key) : href('mark')}>Mark my essay</a><a className="btn" href={href()}>Back to Today</a></div></>}
      <p><button type="button" className="link" onClick={() => store.set<ClockData>('clock', 'now', { ...clock, closed: true })}>Set another clock</button></p>
    </Page>
  );
}
