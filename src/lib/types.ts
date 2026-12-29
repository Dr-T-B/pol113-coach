export type Book = 'begum' | 'tharoor';
export type StepType = 'plan' | 'lesson' | 'background' | 'check' | 'recall' | 'improve' | 'timed' | 'break' | 'selfmark' | 'rewrite' | 'planset' | 'rehearsal' | 'quickplans' | 'findit' | 'cleancopy' | 'readanswers';
export interface Step {
  type: StepType; minutes: number; title?: string; detail?: string | string[]; url?: string; lesson?: string;
  cards?: string[]; items?: string[]; questions?: string[]; sealed?: boolean; essay?: string; essays?: string[]; double?: boolean;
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
  /** Added in version 1.1. Missing only while a device still holds the version 1 data. */
  more?: More;
}
export interface Passage { section: string; from: string; to: string; look_for: string }
export interface Lesson {
  minutes: number; book: Book | 'both' | null; chapter: string | null; question: string; content_note: string | null;
  recall: { minutes: number; intro: string; prompts: string[]; answers: string[] };
  reading: { minutes: number; passages: Passage[]; optional: Passage | null } | null;
  example: { minutes: number; title: string; intro: string; header: string[]; rows: string[][]; after: string } | null;
  notes: { minutes: number; sections: { heading: string; paragraphs: string[] }[] };
  terms: { term: string; meaning: string }[];
  task: { minutes: number; title: string; instructions: string[]; check: string[]; sample: { question: string; paragraphs: string[] } | null };
  exit: { minutes: number; questions: string[]; answers: string[] };
}
export interface FindItem { id: string; book: Book; card: string; find: string; write_down: string; answer: string; seconds: number; chapter: string; section: string; words: string; from: string }
export interface Debate { id: string; book: Book; title: string; question: string; positions: { name: string; case: string; cards: string[] }[]; judge: string; note: string | null; sources: { who: string; title: string; url: string }[]; from: string }
export interface Task { id: string; book: Book; title: string; helps: string; minutes: number; question: string; start_with: string; steps: string[]; check: string[]; cards: string[]; from: string }
export interface More {
  lessons: Record<string, Lesson>; find: FindItem[]; debates: Debate[]; tasks: Task[];
  people: { name: string; book: Book; who: string; use_for: string; cards: string[] }[];
  dates: { date: string; book: Book; event: string; card: string }[];
  terms: { term: string; book: Book; meaning: string; card: string }[];
  wording: { book: Book; topic: string; problem: string; write: string }[];
}

export type Kind = 'step' | 'card' | 'page' | 'attempt' | 'mark' | 'clock' | 'sitting' | 'lesson' | 'find' | 'practice';
export interface Rec<T = any> { kind: Kind; id: string; data: T; updated_at: number; dirty: boolean }

export interface CardData { last: 'right' | 'missed'; on: string; due: string | null; run: number; right: number; missed: number }
/** A plan for one question. `paper` means that she wrote it by hand. `shown` means that she has seen the notes. */
export interface AttemptData { question: string; made: string; started?: number; answer: string; points: string; objection: string; paper?: boolean; shown?: boolean; kept?: boolean }
export type Grade = 'two_two' | 'two_one' | 'first';
/** `editing` means that she is changing marks she had finished. They still count until she finishes again. */
export interface MarkData { essay: string; made: string; grades: Record<string, Grade>; targets: string[]; done?: boolean; editing?: boolean; paper?: boolean; kept?: boolean }
export interface ClockData { mode: 'one' | 'full'; start: number; essay: string | null; question: string | null; looks: number[][]; ended?: number; closed?: boolean }

/** Her answers in one lesson. Each part shows its answers only once she has tried it. */
export interface LessonData { recall: string[]; recallPaper?: boolean; recallShown?: boolean; taskShown?: boolean; exit: string[]; exitPaper?: boolean; exitShown?: boolean; done?: boolean; kept?: boolean }
export interface FindData { last: 'found' | 'missed'; secs: number | null; on: string }
export interface PracticeData { made: string; text?: string; paper?: boolean; started?: number; written?: boolean; checks?: boolean[]; done?: boolean; kept?: boolean }
/** What the parent account may see. The database sends nothing else. */
export interface Progress { last_active: string | null; steps: string[]; plans: { question: string; made: string }[]; sittings: { mode: 'one' | 'full'; essay: string | null; start: number; ended: number }[]; marked: string[]; cards_right: number; cards_missed: number; found: number; practice: number }
