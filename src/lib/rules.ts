// The rules about unit order, mastery and what may be seen when. No screen decides these for itself.
import type { Book, Card, CardData, Essay, FindData, FindItem, MarkData, Pack, Question, Unit } from './types.ts';

export const stepId = (unit: number, i: number) => `u${unit}:${i}`;
export const checkId = (unit: number, i: number) => `u${unit}:c${i}`;

/** The unit to show first: the first unit with an unfinished step, or Unit 1 if all are done. */
export const homeUnit = (pack: Pack, done: (id: string) => boolean) =>
  pack.units.find(u => u.steps.some((_, i) => !done(stepId(u.index, i))))?.index ?? 1;

/** Work left from earlier units, so that skipped steps never just disappear. */
export function leftOver(pack: Pack, activeUnitIndex: number, done: (id: string) => boolean): { unit: Unit; steps: number }[] {
  return pack.units.filter(u => u.index < activeUnitIndex).map(u => {
    const left = u.steps.filter((_, i) => !done(stepId(u.index, i)));
    return { unit: u, steps: left.length };
  }).filter(u => u.steps);
}

export const nextStep = (unit: Unit, done: (id: string) => boolean) => unit.steps.findIndex((_, i) => !done(stepId(unit.index, i)));

// --- Questions
export const canSeeQuestion = () => true;
export const isMarked = (marks: MarkData[], essay: string) => marks.some(m => m.essay === essay && m.done);
export type Wait = null | { why: 'mark'; essay: Essay };

/** What the notes on a question are still waiting for, or null if she may read them once she has made a plan. */
export function notesWait(pack: Pack, q: Question, marks: MarkData[]): Wait {
  return q.notes_after ? essayWait(pack, q.notes_after, marks) : null;
}

/** A practice essay counts as written once its step is ticked, or once a sitting record exists for it. */
export const isWritten = (_e: Essay, ticked: boolean, hasSitting = false) => ticked || hasSitting;
export const mapsWait = (pack: Pack, book: Book, marks: MarkData[]) => essayWait(pack, pack.books[book].maps_after, marks);
function essayWait(pack: Pack, key: string, marks: MarkData[]): Wait {
  const essay = pack.essays.find(e => e.key === key)!;
  return isMarked(marks, key) ? null : { why: 'mark', essay };
}

// --- Lessons. All 18 lessons are open (LS01 still checks that baseline practice plans are done first).
export const lessonOpen = () => true;

// --- Find It. Missed ones first, then unseen ones, then ones she has found before.
export function findRound(items: FindItem[], state: (id: string) => FindData | undefined, size = 5): FindItem[] {
  const rank = (f: FindItem) => { const s = state(f.id); return !s ? 1 : s.last === 'missed' ? 0 : 2; };
  return items.map((f, i) => ({ f, i, r: rank(f) })).sort((a, b) => a.r - b.r || a.i - b.i).slice(0, size).map(x => x.f);
}

// --- Cards (date-free mastery)
export function markCard(old: CardData | undefined, right: boolean): CardData {
  const run = right ? (old?.run ?? 0) + 1 : 0;
  return { last: right ? 'right' : 'missed', run, right: (old?.right ?? 0) + (right ? 1 : 0), missed: (old?.missed ?? 0) + (right ? 0 : 1) };
}

export interface Deck { missed: string[]; review: string[]; fresh: string[] }
/** Takes one book's cards and the other's in turn, so that neither book waits for the other to finish. */
function inTurn(cards: Card[]): Card[] {
  const a = cards.filter(c => c.book === 'begum'), b = cards.filter(c => c.book === 'tharoor');
  return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i], b[i]]).flat().filter((c): c is Card => Boolean(c));
}

/** Available cards: ones she missed first, then unseen cards, then cards marked right (lowest streak first). */
export function deck(cards: Card[], state: (id: string) => CardData | undefined): Deck {
  const d: Deck = { missed: [], review: [], fresh: [] };
  const reviewed: { id: string; run: number; i: number }[] = [];
  inTurn(cards).forEach((c, i) => {
    const s = state(c.id);
    if (!s) d.fresh.push(c.id);
    else if (s.last === 'missed') d.missed.push(c.id);
    else reviewed.push({ id: c.id, run: s.run, i });
  });
  d.review = reviewed.sort((a, b) => a.run - b.run || a.i - b.i).map(x => x.id);
  return d;
}

/** One round: missed first, then fresh (half of the round is reserved for new cards so missed cards never crowd them out), then review. */
export function cardRound(d: Deck, size: number): string[] {
  const reservedFresh = Math.min(d.fresh.length, Math.max(Math.floor(size / 2), size - d.missed.length - d.review.length));
  const missed = d.missed.slice(0, size - reservedFresh);
  const freshCount = Math.min(d.fresh.length, Math.max(reservedFresh, size - missed.length - d.review.length));
  const fresh = d.fresh.slice(0, freshCount);
  const review = d.review.slice(0, Math.max(0, size - missed.length - fresh.length));
  return [...missed, ...fresh, ...review];
}

// --- Manual exam stages
export type StageName = 'plan' | 'write' | 'check';
export interface ExamStage { name: StageName; essay: 0 | 1 }
export const LOOKS = 3;
export function examStages(mode: 'one' | 'full'): ExamStage[] {
  const one = (essay: 0 | 1): ExamStage[] => [{ name: 'plan', essay }, { name: 'write', essay }, { name: 'check', essay }];
  return mode === 'full' ? [...one(0), ...one(1)] : one(0);
}
