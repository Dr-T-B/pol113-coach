// The rules about days, order and what may be seen when. No screen decides these for itself.
import type { Card, CardData, Day, Essay, FindData, FindItem, MarkData, Pack, Question } from './types.ts';

export const EXAM_DATE = '2027-01-07';
export const FIRST_DATE = '2026-12-30';
export const RULE_FROM = '2027-01-05';

const london = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' });
/** Today's date in London, whatever the phone's time zone is. */
export const dateOf = (ms: number) => london.format(ms);
export const addDays = (date: string, n: number) => new Date(Date.parse(date + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
export const shortDay = (date: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(Date.parse(date + 'T12:00:00Z'));
export const longDay = (date: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.parse(date + 'T12:00:00Z'));
export const timeOf = (ms: number) => new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Europe/London' }).format(ms).replace(' ', '').toLowerCase();

/** 1pm in London on a winter date. London is on UTC from late October to late March. */
export const onePm = (date: string) => Date.parse(date + 'T13:00:00Z');

export const stepId = (date: string, i: number) => `${date}:${i}`;
export const checkId = (date: string, i: number) => `${date}:c${i}`;

/** The day to show first: today during the programme, the first day before it. */
export const homeDate = (pack: Pack, today: string) => today < FIRST_DATE ? FIRST_DATE : today >= EXAM_DATE ? EXAM_DATE : pack.days.some(d => d.date === today) ? today : FIRST_DATE;
/** Work left from earlier days, so that a missed day never just disappears. Breaks don't count, and nothing is raised on exam day. */
export function leftOver(pack: Pack, today: string, done: (id: string) => boolean): { date: string; steps: number; minutes: number }[] {
  if (today >= EXAM_DATE) return [];
  return pack.days.filter(d => d.date < today).map(d => {
    const left = d.steps.filter((s, i) => s.type !== 'break' && !done(stepId(d.date, i)));
    return { date: d.date, steps: left.length, minutes: left.reduce((n, s) => n + s.minutes, 0) };
  }).filter(d => d.steps);
}
export const nextStep = (day: Day, done: (id: string) => boolean) => day.steps.findIndex((_, i) => !done(stepId(day.date, i)));

// --- Questions
export const canSeeQuestion = (q: Question, today: string) => !q.from || today >= q.from;
export const isMarked = (marks: MarkData[], essay: string) => marks.some(m => m.essay === essay && m.done);
export type Wait = null | { why: 'mark'; essay: Essay } | { why: 'day'; date: string };
/** What the notes on a question are still waiting for, or null if she may read them once she has made a plan. */
export function notesWait(pack: Pack, q: Question, today: string, marks: MarkData[]): Wait {
  if (q.notes_from && today < q.notes_from) return { why: 'day', date: q.notes_from };
  return q.notes_after ? essayWait(pack, q.notes_after, today, marks) : null;
}
/** A timed essay counts as written once its step is ticked, or once 90 minutes have passed since 1pm on its day. */
export const isWritten = (e: Essay, now: number, ticked: boolean) => ticked || now >= onePm(e.sat) + 90 * MIN;
export const mapsWait = (pack: Pack, book: 'begum' | 'tharoor', today: string, marks: MarkData[]) => essayWait(pack, pack.books[book].maps_after, today, marks);
function essayWait(pack: Pack, key: string, today: string, marks: MarkData[]): Wait {
  const essay = pack.essays.find(e => e.key === key)!;
  if (today < essay.mark_from) return { why: 'day', date: essay.mark_from };
  return isMarked(marks, key) ? null : { why: 'mark', essay };
}

// --- Lessons. Each opens on its own day, because it builds on the day before.
export const lessonOpen = (l: { day: string }, today: string) => today >= l.day;

// --- Find It. Missed ones first, then new ones, then ones she has found before.
export function findRound(items: FindItem[], state: (id: string) => FindData | undefined, today: string, size = 5): FindItem[] {
  const rank = (f: FindItem) => { const s = state(f.id); return !s ? 1 : s.last === 'missed' ? 0 : 2; };
  return items.filter(f => f.from <= today).map((f, i) => ({ f, i, r: rank(f) })).sort((a, b) => a.r - b.r || a.i - b.i).slice(0, size).map(x => x.f);
}

// --- Cards
export const isTaught = (c: Card, today: string) => c.from <= today;
/** Missed: back tomorrow. Right: back after 2 days, then 3, then not again before the exam unless she chooses to. */
export function markCard(old: CardData | undefined, right: boolean, today: string): CardData {
  // Getting it right again on the same day never moves its return. A card missed today still comes back tomorrow,
  // and three goes in one afternoon are not the same as three days.
  if (right && old?.on === today) return { ...old, right: old.right + 1 };
  const run = right ? (old?.run ?? 0) + 1 : 0;
  const gap = right ? [2, 3][run - 1] ?? null : 1;
  const due = gap === null ? null : addDays(today, gap);
  return { last: right ? 'right' : 'missed', on: today, due: due && due < EXAM_DATE ? due : null, run, right: (old?.right ?? 0) + (right ? 1 : 0), missed: (old?.missed ?? 0) + (right ? 0 : 1) };
}
export interface Deck { missed: string[]; review: string[]; fresh: string[] }
/** Takes one book's cards and the other's in turn, so that neither book waits for the other to finish. */
function inTurn(cards: Card[]): Card[] {
  const a = cards.filter(c => c.book === 'begum'), b = cards.filter(c => c.book === 'tharoor');
  return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i], b[i]]).flat().filter((c): c is Card => Boolean(c));
}
/** Today's cards: ones she missed first, then ones due again, then new ones. */
export function deck(cards: Card[], state: (id: string) => CardData | undefined, today: string): Deck {
  const d: Deck = { missed: [], review: [], fresh: [] };
  for (const c of inTurn(cards)) {
    if (!isTaught(c, today)) continue;
    const s = state(c.id);
    if (!s) d.fresh.push(c.id);
    else if (s.due && s.due <= today) (s.last === 'missed' ? d.missed : d.review).push(c.id);
  }
  return d;
}

/** One round. Half of it is kept for new cards, so that cards coming back can never keep the new ones out. Either half may use room that the other leaves. */
export function cardRound(d: Deck, size: number): string[] {
  const back = [...d.missed, ...d.review], fresh = d.fresh.slice(0, Math.max(Math.floor(size / 2), size - back.length));
  return [...back.slice(0, size - fresh.length), ...fresh];
}

// --- Exam clock
const MIN = 60_000;
export type StageName = 'plan' | 'write' | 'check';
export interface Stage { name: StageName; essay: 0 | 1; from: number; to: number }
/** Everything is worked out from the start time, so a locked phone never loses a minute. */
export function stages(mode: 'one' | 'full', start: number): Stage[] {
  const one = (e: 0 | 1): Stage[] => {
    const s = start + e * 90 * MIN;
    return [{ name: 'plan', essay: e, from: s, to: s + 10 * MIN }, { name: 'write', essay: e, from: s + 10 * MIN, to: s + 80 * MIN }, { name: 'check', essay: e, from: s + 80 * MIN, to: s + 90 * MIN }];
  };
  return mode === 'full' ? [...one(0), ...one(1)] : one(0);
}
export const stageAt = (list: Stage[], now: number) => list.findIndex(s => now < s.to);
export const LOOKS = 3, LOOK_MS = 90_000;
/** Counts down in whole seconds, and shows 0:00 only at the end. */
export function countdown(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`;
}
/** 1pm can be used as the start on the day itself, until the first essay's planning time is over. */
export const canUseOnePm = (now: number) => now < onePm(dateOf(now)) + 10 * MIN;
