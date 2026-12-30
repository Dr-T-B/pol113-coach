import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { store, useStore } from '../lib/store.ts';
import type { Book, Card } from '../lib/types.ts';

export const BOOK: Record<Book, { short: string; title: string; author: string }> = {
  begum: { short: 'Begum', title: 'From Sylhet to Spitalfields', author: 'Shabna Begum' },
  tharoor: { short: 'Tharoor', title: 'Inglorious Empire', author: 'Shashi Tharoor' },
};
export const chapterName = (c: Pick<Card, 'chapter'>) => c.chapter === '0' ? 'Introduction' : `Chapter ${c.chapter}`;
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/** Shows **bold** text, and turns codes such as S1 into buttons that open the card. */
export function Rich({ text, codes = false }: { text: string; codes?: boolean }) {
  const open = useContext(OpenCard), { pack } = useStore();
  const bold = text.split(/\*\*(.+?)\*\*/g);
  return <>{bold.map((part, i) => i % 2 ? <strong key={i}>{part}</strong> : !codes ? part :
    // A bracket or comma stays on the same line as the code beside it.
    part.split(/(\(?\b[A-Z]\d{1,2}\b[),.;:]*)/g).map((t, j) => {
      const m = j % 2 ? /^(\(?)([A-Z]\d{1,2})(.*)$/.exec(t) : null;
      if (!m || !pack?.cards.some(c => c.id === m[2])) return t;
      const page = store.get<{ page: string }>('page', m[2]!)?.page?.trim();
      return <span key={`${i}.${j}`} className="nb">{m[1]}<button type="button" className="code" onClick={() => open(m[2]!)} aria-label={`Card ${m[2]}`}>{m[2]}{page ? ` (p. ${page})` : ''}</button>{m[3]}</span>;
    }))}</>;
}

/** A native dialog. The browser handles focus, Escape and the page behind it. */
export function Dialog({ title, onClose, children, className }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal();
    // Start at the title, not in the first box, so that a phone doesn't open its keyboard. A confirmation starts on its safe button.
    if (!d.classList.contains('confirm')) { d.querySelector('h1')?.focus(); d.scrollTop = 0; }
    return () => d.close(); }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} className={className} onClose={onClose}
      onClick={e => { if (e.target === e.currentTarget) { const r = e.currentTarget.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.currentTarget.close(); } }}>
      <h1 id={id} tabIndex={-1}>{title}</h1>
      {children}
    </dialog>
  );
}
export function Confirm({ title, children, yes, no, onYes, onClose }: { title: string; children: ReactNode; yes: string; no: string; onYes: () => void; onClose: () => void }) {
  return (
    <Dialog title={title} onClose={onClose} className="confirm">
      <p>{children}</p>
      <div className="row">
        <button type="button" className="btn" autoFocus onClick={onClose}>{no}</button>
        <button type="button" className="btn danger" onClick={() => { onYes(); onClose(); }}>{yes}</button>
      </div>
    </Dialog>
  );
}

const OpenCard = createContext<(id: string) => void>(() => {});
export function CardWindow({ children }: { children: ReactNode }) {
  const [id, setId] = useState<string | null>(null), { pack } = useStore();
  const card = pack?.cards.find(c => c.id === id);
  return (
    <OpenCard.Provider value={setId}>
      {children}
      {card && <Dialog title={card.prompt} onClose={() => setId(null)} className="cardwindow">
        <CardFacts card={card} />
        <CardAnswer card={card} />
        <div className="row"><button type="button" className="btn" onClick={() => setId(null)}>Close</button></div>
      </Dialog>}
    </OpenCard.Provider>
  );
}
export function CardFacts({ card }: { card: Card }) {
  return <p className={`facts ${card.book}`}><span className="tag">{card.id}</span> {BOOK[card.book].short}, {chapterName(card)}</p>;
}
export function CardAnswer({ card }: { card: Card }) {
  return (
    <div className="answer">
      <p className="lead"><Rich text={card.answer} /></p>
      <p><b>Why it matters:</b> <Rich text={card.so_what} /></p>
      {card.quote && <p><b>Short quotation:</b> “{card.quote}”</p>}
      {card.caution && <p className="care"><b>Take care:</b> <Rich text={card.caution} /></p>}
      {card.check_copy && <p className="care"><b>Check this one in your own copy.</b> Verify the wording and detail in your printed book.</p>}
      <p className="muted"><b>Speaking:</b> {card.speaker}{card.speaker_type !== 'author' && ` (${card.speaker_type})`}. <b>Section:</b> {card.section}</p>
      <PageBox id={card.id} />
    </div>
  );
}
export function PageBox({ id }: { id: string }) {
  const s = useStore(), field = useId();
  return (
    <p className="pagebox">
      <label htmlFor={field}>Page in your copy</label>
      <input id={field} inputMode="numeric" autoComplete="off" maxLength={12} value={s.get<{ page: string }>('page', id)?.page ?? ''} onChange={e => s.set('page', id, { page: e.target.value })} />
    </p>
  );
}

/** A row of choices where one is always picked. Real radio buttons underneath, so the arrow keys work. */
export function Choice<T extends string>({ label, value, options, onChange, hideLabel, className = '' }: { label: string; value: T | null; options: { value: T; label: string }[]; onChange: (v: T) => void; hideLabel?: boolean; className?: string }) {
  const name = useId();
  return (
    <fieldset className={`choice ${className}`}>
      <legend className={hideLabel ? 'sr' : ''}>{label}</legend>
      <div>{options.map(o => (
        <label key={o.value} data-value={o.value}>
          <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} /><span>{o.label}</span>
        </label>))}
      </div>
    </fieldset>
  );
}
export function BookSwitch({ value, onChange }: { value: Book; onChange: (b: Book) => void }) {
  return <Choice label="Book" hideLabel className="books" value={value} onChange={onChange} options={[{ value: 'begum', label: 'Begum' }, { value: 'tharoor', label: 'Tharoor' }]} />;
}
const BOOK_KEY = 'pol113.book';
/** Remembers which book she was working on. If it can't be stored, nothing is lost. */
export function useBook(): [Book, (b: Book) => void] {
  const [b, set] = useState<Book>(() => { try { return localStorage.getItem(BOOK_KEY) === 'tharoor' ? 'tharoor' : 'begum'; } catch { return 'begum'; } });
  return [b, v => { set(v); try { localStorage.setItem(BOOK_KEY, v); } catch { /* fine */ } }];
}
export function Page({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  const h = useRef<HTMLHeadingElement>(null);
  // A new screen starts at the top, and a screen reader hears its title.
  useEffect(() => { document.title = `${title}. POL113 Coach`; scrollTo(0, 0); h.current?.focus({ preventScroll: true }); }, [title]);
  return <main id="main"><h1 ref={h} tabIndex={-1}>{title}</h1>{intro && <p className="intro">{intro}</p>}{children}</main>;
}
/** Shown only if this device still holds the data from the first version and has not been online since. */
export const NotYet = ({ title }: { title: string }) => <Page title={title}><p className="note">This part needs a connection the first time. Connect to the internet and it will appear in a few seconds.</p></Page>;
export const Field = ({ label, hint, value, onChange, rows = 2 }: { label: string; hint?: string; value: string; onChange: (v: string) => void; rows?: number }) => {
  const id = useId();
  return <p className="field"><label htmlFor={id}>{label}</label>{hint && <span id={id + 'h'} className="hint">{hint}</span>}<textarea id={id} aria-describedby={hint ? id + 'h' : undefined} rows={rows} value={value} onChange={e => onChange(e.target.value)} /></p>;
};
