import { useEffect, useMemo, useRef, useState } from 'react';
import { countdown, findRound, longDay } from '../lib/rules.ts';
import { setDone } from '../lib/progress.ts';
import { href } from '../lib/route.ts';
import { allowSound, chime } from '../lib/signal.ts';
import { store, useStore } from '../lib/store.ts';
import type { FindData, FindItem } from '../lib/types.ts';
import { useNow, useToday } from '../lib/useNow.ts';
import { BOOK, BookSwitch, chapterName, NotYet, Page, PageBox, plural, useBook } from '../ui/bits.tsx';

const stateOf = (id: string) => store.get<FindData>('find', id);

export function FindIt({ set }: { set?: string }) {
  const { pack } = useStore(), today = useToday(), [book, setBook] = useBook();
  const fromSet = useMemo(() => {
    if (!set || !pack?.more) return null;
    const [date, i] = set.split(':'), step = pack.days.find(d => d.date === date)?.steps[Number(i)];
    return step?.items && date! <= today ? step.items.map(c => pack.more!.find.find(f => f.card === c)).filter((f): f is FindItem => Boolean(f)) : null;
  }, [set, pack?.more]);
  const [round, setRound] = useState<{ items: FindItem[]; step?: string } | null>(fromSet && { items: fromSet, step: set });
  if (!pack) return null;
  if (!pack.more) return <NotYet title="Find It" />;
  if (round) return <Round key={round.items.map(f => f.id).join()} items={round.items} today={today} onEnd={() => { if (round.step) history.replaceState(null, '', href('find')); setRound(null); }} onDone={() => round.step && setDone(round.step, true)} />;
  const mine = pack.more.find.filter(f => f.book === book), open = mine.filter(f => f.from <= today), found = open.filter(f => stateOf(f.id)?.last === 'found').length;
  const next = findRound(mine, stateOf, today), first = mine.map(f => f.from).sort()[0]!;
  return (
    <Page title="Find It" intro="Practise finding a passage in your printed book in ninety seconds. In the exam you can look up three things in each essay.">
      <BookSwitch value={book} onChange={setBook} />
      {!open.length ? <p className="note">These start on {longDay(first)}, when you start the chapters.</p> : <>
        <p>{found} of {open.length} found so far{open.length < mine.length && `. ${mine.length - open.length} more to come`}.</p>
        {book === 'begum' && <p className="note">Some of the pages that you turn to in this book print racist slurs or describe attacks.</p>}
        <p>Have {BOOK[book].title} in front of you, closed. Write on paper and never in the book.</p>
        <p><button type="button" className="btn main wide" onClick={() => setRound({ items: next })}>Start {plural(next.length, 'passage')}</button></p>
      </>}
    </Page>
  );
}

function Round({ items, today, onEnd, onDone }: { items: FindItem[]; today: string; onEnd: () => void; onDone: () => void }) {
  const [i, setI] = useState(0), [right, setRight] = useState(0), f = items[i];
  if (!f) return <Page title={`${right} of ${items.length} found`} intro={right === items.length ? 'All of them, in time.' : 'The ones you missed come back first next time.'}><p><button type="button" className="btn main" onClick={onEnd}>Back to Find It</button></p></Page>;
  return (
    <main id="main" className="sitting">
      <p className="bar"><button type="button" className="link" onClick={onEnd}>Stop</button><span>{BOOK[f.book].title}</span><span>{i + 1} of {items.length}</span></p>
      <progress max={items.length} value={i} aria-label="Passages done" />
      <One key={f.id} f={f} onMark={(ok, secs) => {
        store.set<FindData>('find', f.id, { last: ok ? 'found' : 'missed', secs: ok ? secs : null, on: today });
        if (ok) setRight(right + 1);
        if (i + 1 === items.length) onDone();
        setI(i + 1);
      }} />
    </main>
  );
}
function One({ f, onMark }: { f: FindItem; onMark: (ok: boolean, secs: number) => void }) {
  const [start, setStart] = useState<number | null>(null), [stop, setStop] = useState<number | null>(null), now = useNow(200), h = useRef<HTMLHeadingElement>(null), after = useRef<HTMLDivElement>(null);
  const end = start === null ? null : start + f.seconds * 1000, late = end !== null && stop === null && now >= end, over = stop !== null || late;
  useEffect(() => { scrollTo(0, 0); h.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { if (late) chime(1); }, [late]);
  useEffect(() => { if (over) after.current?.focus({ preventScroll: true }); }, [over]);
  const secs = stop && start ? Math.max(1, Math.round((stop - start) / 1000)) : f.seconds;
  return (
    <article className={`card ${f.book}`}>
      <h1 ref={h} tabIndex={-1}>{f.find}</h1>
      <p>Write down {f.write_down}.</p>
      {start === null ? <button type="button" className="btn main wide" onClick={() => { allowSound(); setStart(Date.now()); }}>Start {f.seconds} seconds</button>
        : !over ? <><p className="timer" role="timer" aria-label="Time left">{countdown(end! - now)}</p><button type="button" className="btn main wide" onClick={() => setStop(Date.now())}>Found it</button></>
          : <div ref={after} tabIndex={-1}>
            <p className="lead" role="status">{late ? 'Time’s up. Here’s where it is.' : `${secs} seconds. Is this the place?`}</p>
            <p><b>Where:</b> {chapterName(f)}. {f.section}</p>
            <p><b>Words to look for:</b> “{f.words}”</p>
            <p><b>Answer:</b> {f.answer}</p>
            <PageBox id={f.card} />
            {late ? <button type="button" className="btn main wide" onClick={() => onMark(false, secs)}>Next</button>
              : <div className="row two"><button type="button" className="btn miss" onClick={() => onMark(false, secs)}>No, somewhere else</button><button type="button" className="btn hit" onClick={() => onMark(true, secs)}>Yes, that’s it</button></div>}
          </div>}
    </article>
  );
}
