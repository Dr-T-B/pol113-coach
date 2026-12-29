import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { deck, isTaught, longDay, markCard } from '../lib/rules.ts';
import { isDone, setDone } from '../lib/progress.ts';
import { href } from '../lib/route.ts';
import { store, useStore } from '../lib/store.ts';
import type { Book, Card, CardData } from '../lib/types.ts';
import { useToday } from '../lib/useNow.ts';
import { BOOK, CardAnswer, CardFacts, chapterName, Choice, Page, plural } from '../ui/bits.tsx';

type Filter = Book | 'both';
const SITTING = 16;
const stateOf = (id: string) => store.get<CardData>('card', id);
interface Round { title: string; ids: string[]; practice?: boolean; step?: string }

export function Recall({ set }: { set?: string }) {
  const { pack } = useStore(), today = useToday();
  const [book, setBook] = useState<Filter>('both');
  const setRound0 = useMemo<Round | null>(() => {
    if (!set) return null;
    const [date, i] = set.split(':'), step = pack?.days.find(d => d.date === date)?.steps[Number(i)];
    return step?.cards && date! <= today ? { title: step.title!, ids: step.cards, step: set } : null;
  }, [set]);
  const [round, setRound] = useState<Round | null>(setRound0);
  if (!pack) return null;
  if (round) return <Sitting key={round.title + round.ids.length + round.practice} round={round} today={today} onEnd={setRound} />;

  const cards = pack.cards.filter(c => book === 'both' || c.book === book);
  const d = deck(cards, stateOf, today), due = [...d.missed, ...d.review, ...d.fresh];
  const chapters = [...new Map(cards.filter(c => isTaught(c, today)).map(c => [`${c.book}:${c.chapter}`, c])).values()];
  const todays = pack.days.find(x => x.date === today), ti = todays?.steps.findIndex(s => s.type === 'recall') ?? -1;
  const first = cards.map(c => c.from).sort()[0]!;
  return (
    <Page title="Recall" intro="Say or write your answer before you look. The books can confirm a detail in the exam, but they can’t remember it for you.">
      <Choice label="Book" hideLabel className="books" value={book} onChange={setBook} options={[{ value: 'both', label: 'Both' }, { value: 'begum', label: 'Begum' }, { value: 'tharoor', label: 'Tharoor' }]} />
      {today < first ? <p className="note">Your first cards arrive on {longDay(first)}, when you start the chapters.</p> : <>
        {ti >= 0 && book === 'both' && !isDone(`${today}:${ti}`) && <p><button type="button" className="btn main wide" onClick={() => setRound({ title: todays!.steps[ti]!.title!, ids: todays!.steps[ti]!.cards!, step: `${today}:${ti}` })}>Today’s set: {todays!.steps[ti]!.title!.toLowerCase()}</button></p>}
        <dl className="counts">
          <div><dt>Missed last time</dt><dd>{d.missed.length}</dd></div><div><dt>Due again</dt><dd>{d.review.length}</dd></div><div><dt>New</dt><dd>{d.fresh.length}</dd></div>
        </dl>
        {due.length ? <p><button type="button" className="btn main wide" onClick={() => setRound({ title: 'Today’s cards', ids: due.slice(0, SITTING) })}>Start {plural(Math.min(due.length, SITTING), 'card')}</button></p>
          : <p className="note">Nothing is due. You can still practise a chapter below.</p>}
        <h2>Practise a chapter</h2>
        <ul className="list">{chapters.map(c => {
          const group = cards.filter(x => x.book === c.book && x.chapter === c.chapter), right = group.filter(x => stateOf(x.id)?.last === 'right').length;
          return <li key={c.id}><button type="button" className={`rowbtn ${c.book}`} onClick={() => setRound({ title: `${BOOK[c.book].short}, ${chapterName(c)}`, ids: group.map(x => x.id) })}>
            <span>{BOOK[c.book].short}, {chapterName(c)}</span><span className="muted">{right} of {group.length} right</span></button></li>;
        })}</ul>
      </>}
    </Page>
  );
}

function Sitting({ round, today, onEnd }: { round: Round; today: string; onEnd: (r: Round | null) => void }) {
  const { pack } = useStore();
  const cards = round.ids.map(id => pack!.cards.find(c => c.id === id)).filter((c): c is Card => Boolean(c));
  const [i, setI] = useState(0), [shown, setShown] = useState(false), [text, setText] = useState(''), [missed, setMissed] = useState<string[]>([]);
  const top = useRef<HTMLHeadingElement>(null), answer = useRef<HTMLDivElement>(null);
  const card = cards[i];
  // Focus follows the card: to the question when it changes, and to the answer when it shows.
  useLayoutEffect(() => { scrollTo(0, 0); top.current?.focus({ preventScroll: true }); }, [i]);
  useLayoutEffect(() => { if (shown) answer.current?.focus({ preventScroll: true }); }, [shown]);
  const leave = () => { if (location.hash !== href('recall')) history.replaceState(null, '', href('recall')); onEnd(null); };
  const mark = (right: boolean) => {
    if (!round.practice) store.set('card', card!.id, markCard(stateOf(card!.id), right, today));
    if (!right) setMissed(m => [...m, card!.id]);
    if (i + 1 === cards.length && round.step) setDone(round.step, true);
    setI(i + 1); setShown(false); setText('');
  };
  if (!card) return (
    <Page title={`${cards.length - missed.length} of ${cards.length} right`} intro={missed.length ? round.practice ? 'Read these once more, then leave them.' : 'The ones you missed come back tomorrow.' : 'All of them. Good.'}>
      {missed.length > 0 && <ul className="missed">{missed.map(id => { const c = cards.find(x => x.id === id)!; return <li key={id}><b>{c.prompt}</b><br />{c.answer}</li>; })}</ul>}
      <div className="row">
        {missed.length > 0 && <button type="button" className="btn main" onClick={() => onEnd({ title: 'The ones you missed', ids: missed, practice: true })}>Try these again now</button>}
        <button type="button" className="btn" onClick={leave}>Back to Recall</button>
      </div>
    </Page>
  );
  return (
    <main id="main" className="sitting">
      <p className="bar"><button type="button" className="link" onClick={leave}>Stop</button><span>{round.title}</span><span>{i + 1} of {cards.length}</span></p>
      <progress max={cards.length} value={i} aria-label="Cards done" />
      <article className={`card ${card.book}`}>
        <CardFacts card={card} />
        <h1 ref={top} tabIndex={-1}>{card.prompt}</h1>
        {!shown ? <>
          <p className="field"><label htmlFor="try">Your answer</label><span className="hint">Say it aloud, or write it here. Nobody else sees this, and it isn’t kept.</span>
            <textarea id="try" rows={3} value={text} onChange={e => setText(e.target.value)} /></p>
          <button type="button" className="btn main wide" onClick={() => { setShown(true); }}>I’ve answered. Show me</button>
        </> : <div ref={answer} tabIndex={-1}>
          {text.trim() && <p className="yours"><b>You wrote:</b> {text}</p>}
          <CardAnswer card={card} />
          <div className="row two"><button type="button" className="btn miss" onClick={() => mark(false)}>Missed it</button><button type="button" className="btn hit" onClick={() => mark(true)}>Got it right</button></div>
        </div>}
      </article>
    </main>
  );
}
