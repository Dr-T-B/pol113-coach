import { useDeferredValue, useState, type ReactNode } from 'react';
import { useStore } from '../lib/store.ts';
import type { Book } from '../lib/types.ts';
import { BOOK, Choice, NotYet, Page, plural, Rich } from '../ui/bits.tsx';

type Tab = 'people' | 'dates' | 'terms' | 'wording';
const TABS: { value: Tab; label: string }[] = [{ value: 'people', label: 'People' }, { value: 'dates', label: 'Dates' }, { value: 'terms', label: 'Terms' }, { value: 'wording', label: 'Safe wording' }];
const plain = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[‘’“”'"]/g, '').replace(/[^a-z0-9]+/g, ' ');

export function Reference() {
  const { pack } = useStore(), [tab, setTab] = useState<Tab>('people'), [book, setBook] = useState<Book | 'both'>('both'), [text, setText] = useState('');
  const q = plain(useDeferredValue(text).trim());
  if (!pack) return null;
  if (!pack.more) return <NotYet title="Reference" />;
  const m = pack.more, words = q.split(/\s+/).filter(Boolean);
  const pick = <T extends { book: Book }>(list: T[]) => list.filter(x => (book === 'both' || x.book === book) && (!words.length || words.every(w => ` ${plain(Object.values(x).flat().join(' '))}`.includes(` ${w}`))));
  const rows: Record<Tab, { key: string; book: Book; head: string; body: ReactNode }[]> = {
    people: pick(m.people).map(p => ({ key: p.name + p.book, book: p.book, head: p.name, body: <><p>{p.who}</p><p className="muted"><b>Use for:</b> {p.use_for} (<Rich text={p.cards.join(', ')} codes />)</p></> })),
    dates: pick(m.dates).map((d, i) => ({ key: d.date + i, book: d.book, head: d.date, body: <p>{d.event} (<Rich text={d.card} codes />)</p> })),
    terms: pick(m.terms).map(t => ({ key: t.term + t.book, book: t.book, head: t.term, body: <p>{t.meaning} (<Rich text={t.card} codes />)</p> })),
    wording: pick(m.wording).map(w => ({ key: w.topic, book: w.book, head: w.topic, body: <><p>{w.problem}</p><p><b>Write:</b> {w.write}</p></> })),
  };
  const shown = words.length ? TABS.filter(t => rows[t.value].length) : TABS.filter(t => t.value === tab), total = TABS.reduce((n, t) => n + rows[t.value].length, 0);
  return (
    <Page title="Reference" intro="People, dates and terms from both books, and safe wording for places where a book contradicts itself or is out of date.">
      <p className="field"><label htmlFor="q">Search all of it</label><input id="q" type="search" autoComplete="off" value={text} onChange={e => setText(e.target.value)} /></p>
      <Choice label="Book" hideLabel className="books" value={book} onChange={setBook} options={[{ value: 'both', label: 'Both' }, { value: 'begum', label: 'Begum' }, { value: 'tharoor', label: 'Tharoor' }]} />
      {!words.length && <Choice label="Show" hideLabel value={tab} onChange={setTab} options={TABS} />}
      <p role="status" className={words.length ? '' : 'sr'}>{words.length ? total ? `${plural(total, 'result')}.` : 'Nothing matches. Try one word, or part of a name.' : ''}</p>
      {shown.map(t => (
        <section key={t.value}>
          <h2>{t.label} <small>{rows[t.value].length}</small></h2>
          {t.value === 'wording' && !words.length && <p>You don’t need to mention the problem in an essay. Just use the safe wording.</p>}
          <dl className="ref">{rows[t.value].map(r => <div key={r.key} className={r.book}><dt>{r.head}<span className="sr">, {BOOK[r.book].short}</span></dt><dd>{r.body}</dd></div>)}</dl>
        </section>))}
    </Page>
  );
}
