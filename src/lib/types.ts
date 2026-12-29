export type Book = 'begum' | 'tharoor';
export type StepType = 'plan' | 'lesson' | 'background' | 'check' | 'recall' | 'improve' | 'timed' | 'break' | 'selfmark' | 'rewrite' | 'planset' | 'rehearsal' | 'quickplans' | 'findit' | 'cleancopy' | 'readanswers';
export interface Step {
  type: StepType; minutes: number; title?: string; detail?: string | string[]; url?: string; lesson?: string;
  cards?: string[]; questions?: string[]; sealed?: boolean; essay?: string; essays?: string[]; double?: boolean;
}
export interface Day {
  date: string; name: string; goal: string; need: string; content_note: string | null; self_check: string[];
  after: { if: string; do: string }[] | null; exam_day: [string, string][] | null; steps: Step[];
}
export interface Card {
  id: string; book: Book; chapter: string; section: string; speaker: string; speaker_type: string;
  prompt: string; answer: string; so_what: string; quote: string | null; caution: string | null; from: string;
}
export interface Question {
  id: string; paper: string; book: Book; label: string; marks: number; minutes: number; wording: string;
  parts: string[]; trap: string; planning: string[]; objection: string; map: string[]; ways: string[];
  bands: { first: string; two_one: string; two_two: string };
  from: string | null; notes_from: string | null; notes_after: string | null;
}
export interface ArgumentMap { id: string; line: string; claim: string; steps: { point: string; cards: string[] }[]; objection: string; reply: string }
export interface BookPart { paper: string; intro: string; parts: { part: string; strong: string; mistake: string }[]; maps_after: string; maps: ArgumentMap[] }
export interface Essay { key: string; title: string; book: Book; paper: string; question: string | null; sat: string; mark_from: string }
export interface Criterion { id: string; name: string; marks: number; check: string; lift_to_21: string; lift_to_first: string; standards: { name: string; text: string }[] }
export interface Pack {
  version: string; approved: string; hash: string; days: Day[]; lessons: { id: string; n: number; title: string; day: string }[];
  cards: Card[]; questions: Question[]; books: Record<Book, BookPart>; essays: Essay[];
  marking: { label: string; source: { title: string; url: string }; criteria: Criterion[] };
}

export type Kind = 'step' | 'card' | 'page' | 'attempt' | 'mark' | 'clock' | 'sitting';
export interface Rec<T = any> { kind: Kind; id: string; data: T; updated_at: number; dirty: boolean }

export interface CardData { last: 'right' | 'missed'; on: string; due: string | null; run: number; right: number; missed: number }
/** A plan for one question. `paper` means that she wrote it by hand. `shown` means that she has seen the notes. */
export interface AttemptData { question: string; made: string; started?: number; answer: string; points: string; objection: string; paper?: boolean; shown?: boolean; kept?: boolean }
export type Grade = 'two_two' | 'two_one' | 'first';
export interface MarkData { essay: string; made: string; grades: Record<string, Grade>; targets: string[]; done?: boolean; paper?: boolean; kept?: boolean }
export interface ClockData { mode: 'one' | 'full'; start: number; essay: string | null; question: string | null; looks: number[][]; ended?: number; closed?: boolean }
