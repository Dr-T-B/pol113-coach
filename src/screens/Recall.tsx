import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cardRound, deck, markCard } from '../lib/rules.ts';
import { setDone } from '../lib/progress.ts';
import { href } from '../lib/route.ts';
import { store, useStore } from '../lib/store.ts';
import type { Book, Card, CardData } from '../lib/types.ts';
import { BOOK, CardAnswer, CardFacts, chapterName, Choice, Page, plural } from '../ui/bits.tsx';

type Filter = Book | 'both';
const SITTING = 16;
const stateOf = (id: string) => store.get<CardData>('card', id);
interface Round { title: string; ids: string[]; practice?: boolean; step?: string }

export function Recall({ set }: { set?: string }) {
  const { pack } = useStore();
  const [book, setBook] = useState<Filter>('both');
  const [chapter, setChapter] = useState<string>('all');
  const setRound0 = useMemo<Round | null>(() => {
    if (!set || !pack) return null;
    const match = /^u(\d+):(\d+)$/.exec(set);
    const step = match ? pack.units.find(u => u.index === Number(match[1]))?.steps[Number(match[2])] : undefined;
    return step?.cards ? { title: step.title!, ids: step.cards, step: set } : null;
  }, [set, pack]);
  const [round, setRound] = useState<Round | null>(setRound0);
  if (!pack) return null;
  if (round) return <Sitting key={round.title + round.ids.length + round.practice} round={round} onEnd={setRound} />;

  const byBook = pack.cards.filter(c => book === 'both' || c.book === book);
  const chapters = [...new Map(byBook.map(c => [`${c.book}:${c.chapter}`, c])).values()];
  const activeChapter = chapter === 'all' || chapters.some(c => `${c.book}:${c.chapter}` === chapter) ? chapter : 'all';
  const cards = activeChapter === 'all' ? byBook : byBook.filter(c => `${c.book}:${c.chapter}` === activeChapter);
  const d = deck(cards, stateOf), due = cardRound(d, SITTING);
  return (
    <Page title="Recall" intro="Say or write your answer before you look. The books can confirm a detail in the exam, but they can’t remember it for you.">
      <Choice label="Book" hideLabel className="books" value={book} onChange={v => { setBook(v); setChapter('all'); }} options={[{ value: 'both', label: 'Both' }, { value: 'begum', label: 'Begum' }, { value: 'tharoor', label: 'Tharoor' }]} />
      <p className="field">
        <label htmlFor="recall-ch">Chapter</label>
        <select id="recall-ch" value={activeChapter} onChange={e => setChapter(e.target.value)}>
          <option value="all">All chapters</option>
          {chapters.map(c => <option key={`${c.book}:${c.chapter}`} value={`${c.book}:${c.chapter}`}>{BOOK[c.book].short}, {chapterName(c)}</option>)}
        </select>
      </p>
      <dl className="counts">
        <div><dt>Missed last time</dt><dd>{d.missed.length}</dd></div><div><dt>New</dt><dd>{d.fresh.length}</dd></div><div><dt>Review</dt><dd>{d.review.length}</dd></div>
      </dl>
      {due.length > 0 && <p><button type="button" className="btn main wide" onClick={() => setRound({ title: 'Recall round', ids: due })}>Start {plural(due.length, 'card')}</button></p>}
      <h2>Practise a chapter</h2>
      <ul className="list">{chapters.map(c => {
        const group = byBook.filter(x => x.book === c.book && x.chapter === c.chapter), right = group.filter(x => stateOf(x.id)?.last === 'right').length;
        return <li key={c.id}><button type="button" className={`rowbtn ${c.book}`} onClick={() => setRound({ title: `${BOOK[c.book].short}, ${chapterName(c)}`, ids: group.map(x => x.id) })}>
          <span>{BOOK[c.book].short}, {chapterName(c)}</span><span className="muted">{right} of {group.length} right</span></button></li>;
      })}</ul>
    </Page>
  );
}

function Sitting({ round, onEnd }: { round: Round; onEnd: (r: Round | null) => void }) {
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
    if (!round.practice) store.set('card', card!.id, markCard(stateOf(card!.id), right));
    if (!right) setMissed(m => [...m, card!.id]);
    if (i + 1 === cards.length && round.step) setDone(round.step, true);
    setI(i + 1); setShown(false); setText('');
  };
  if (!card) return (
    <Page title={`${cards.length - missed.length} of ${cards.length} right`} intro={missed.length ? round.practice ? 'Read these once more, then leave them.' : 'Missed cards come back first in your next round.' : 'All of them. Good.'}>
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
