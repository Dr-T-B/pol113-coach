import { useEffect, useMemo, useRef, useState } from 'react';
import { findRound } from '../lib/rules.ts';
import { setDone } from '../lib/progress.ts';
import { href } from '../lib/route.ts';
import { store, useStore } from '../lib/store.ts';
import type { FindData, FindItem } from '../lib/types.ts';
import { BOOK, BookSwitch, chapterName, NotYet, Page, PageBox, plural, useBook } from '../ui/bits.tsx';

const stateOf = (id: string) => store.get<FindData>('find', id);

export function FindIt({ set }: { set?: string }) {
  const { pack } = useStore(), [book, setBook] = useBook();
  const fromSet = useMemo(() => {
    if (!set || !pack?.more) return null;
    const match = /^u(\d+):(\d+)$/.exec(set);
    const step = match ? pack.units.find(u => u.index === Number(match[1]))?.steps[Number(match[2])] : undefined;
    return step?.items ? step.items.map(c => pack.more!.find.find(f => f.card === c)).filter((f): f is FindItem => Boolean(f)) : null;
  }, [set, pack]);
  const [round, setRound] = useState<{ items: FindItem[]; step?: string } | null>(fromSet && { items: fromSet, step: set });
  if (!pack) return null;
  if (!pack.more) return <NotYet title="Find It" />;
  if (round) return <Round key={round.items.map(f => f.id).join()} items={round.items} onEnd={() => { if (round.step) history.replaceState(null, '', href('find')); setRound(null); }} onDone={() => round.step && setDone(round.step, true)} />;
  const mine = pack.more.find.filter(f => f.book === book), found = mine.filter(f => stateOf(f.id)?.last === 'found').length;
  const next = findRound(mine, stateOf);
  return (
    <Page title="Find It" intro="Practise finding a passage in your printed book. In the exam you can look up three things in each essay.">
      <BookSwitch value={book} onChange={setBook} />
      <p>{found} of {mine.length} found so far.</p>
      {book === 'begum' && <p className="note">Some of the pages that you turn to in this book print racist slurs or describe attacks.</p>}
      <p>Have {BOOK[book].title} in front of you, closed. Write on paper and never in the book.</p>
      <p><button type="button" className="btn main wide" onClick={() => setRound({ items: next })}>Start {plural(next.length, 'passage')}</button></p>
    </Page>
  );
}

function Round({ items, onEnd, onDone }: { items: FindItem[]; onEnd: () => void; onDone: () => void }) {
  const [i, setI] = useState(0), [right, setRight] = useState(0), f = items[i];
  if (!f) return <Page title={`${right} of ${items.length} found`} intro={right === items.length ? 'All of them found.' : 'The ones you missed come back first next time.'}><p><button type="button" className="btn main" onClick={onEnd}>Back to Find It</button></p></Page>;
  return (
    <main id="main" className="sitting">
      <p className="bar"><button type="button" className="link" onClick={onEnd}>Stop</button><span>{BOOK[f.book].title}</span><span>{i + 1} of {items.length}</span></p>
      <progress max={items.length} value={i} aria-label="Passages done" />
      <One key={f.id} f={f} onMark={ok => {
        store.set<FindData>('find', f.id, { last: ok ? 'found' : 'missed' });
        if (ok) setRight(right + 1);
        if (i + 1 === items.length) onDone();
        setI(i + 1);
      }} />
    </main>
  );
}
function One({ f, onMark }: { f: FindItem; onMark: (ok: boolean) => void }) {
  const [choice, setChoice] = useState<'found' | 'missed' | null>(null), h = useRef<HTMLHeadingElement>(null), after = useRef<HTMLDivElement>(null);
  useEffect(() => { scrollTo(0, 0); h.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { if (choice) after.current?.focus({ preventScroll: true }); }, [choice]);
  return (
    <article className={`card ${f.book}`}>
      <h1 ref={h} tabIndex={-1}>{f.find}</h1>
      <p>Write down {f.write_down}.</p>
      {!choice ? <div className="row two">
        <button type="button" className="btn miss" onClick={() => setChoice('missed')}>Could not find it</button>
        <button type="button" className="btn main" onClick={() => setChoice('found')}>Found it</button>
      </div> : <div ref={after} tabIndex={-1}>
        <p className="lead" role="status">{choice === 'missed' ? 'Here is where it is.' : 'Is this the place?'}</p>
        <p><b>Where:</b> {chapterName(f)}. {f.section}</p>
        <p><b>Words to look for:</b> “{f.words}”</p>
        <p><b>Answer:</b> {f.answer}</p>
        <PageBox id={f.card} />
        {choice === 'missed' ? <button type="button" className="btn main wide" onClick={() => onMark(false)}>Next</button>
          : <div className="row two"><button type="button" className="btn miss" onClick={() => onMark(false)}>No, somewhere else</button><button type="button" className="btn hit" onClick={() => onMark(true)}>Yes, that’s it</button></div>}
      </div>}
    </article>
  );
}
