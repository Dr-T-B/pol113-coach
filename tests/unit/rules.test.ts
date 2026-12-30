import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { canSeeQuestion, cardRound, deck, examStages, findRound, homeUnit, isMarked, isWritten, leftOver, lessonOpen, LOOKS, mapsWait, markCard, notesWait, stepId } from '../../src/lib/rules.ts';
import { merge } from '../../src/lib/merge.ts';
import type { CardData, FindData, MarkData, Pack, Rec } from '../../src/lib/types.ts';

const pack = JSON.parse(readFileSync(new URL('../../server/pack.json', import.meta.url), 'utf8')) as Pack;
const q = (id: string) => pack.questions.find(x => x.id === id)!;
const marked = (essay: string): MarkData => ({ essay, made: '', grades: {}, targets: [], done: true });

test('homeUnit opens on the first unit with unfinished steps', () => {
  expect(homeUnit(pack, () => false)).toBe(1);
  expect(homeUnit(pack, id => id.startsWith('u1:'))).toBe(2);
  expect(homeUnit(pack, () => true)).toBe(1);
});
test('all 27 open questions and all 18 lessons are available immediately', () => {
  expect(pack.questions.filter(() => canSeeQuestion())).toHaveLength(27);
  expect(pack.lessons.filter(() => lessonOpen())).toHaveLength(18);
});
test('notes on Q2-00 wait only until its matching essay is marked', () => {
  expect(notesWait(pack, q('Q2-00'), [])).toMatchObject({ why: 'mark' });
  expect(notesWait(pack, q('Q2-00'), [marked('u4:3')])).toBeNull();
  expect(notesWait(pack, q('Q1-04'), [])).toBeNull();
});
test('lines of argument wait for the practice essay on their own book', () => {
  expect(mapsWait(pack, 'begum', [])).toMatchObject({ why: 'mark' });
  expect(mapsWait(pack, 'begum', [marked('u4:3')])).toBeNull();
  expect(mapsWait(pack, 'tharoor', [marked('u4:3')])).toMatchObject({ why: 'mark' });
  expect(mapsWait(pack, 'tharoor', [marked('u5:4')])).toBeNull();
  expect(isMarked([{ ...marked('x'), done: false }], 'x')).toBe(false);
});
test('a card tracks streak and counts without dates', () => {
  const missed = markCard(undefined, false);
  expect(missed).toEqual({ last: 'missed', run: 0, right: 0, missed: 1 });
  const right = markCard(missed, true);
  expect(right).toEqual({ last: 'right', run: 1, right: 1, missed: 1 });
  expect(markCard(right, true)).toEqual({ last: 'right', run: 2, right: 2, missed: 1 });
  expect(markCard(right, false)).toEqual({ last: 'missed', run: 0, right: 1, missed: 2 });
});
test('a round puts missed cards first, reserves half for new cards, and shares them between the books', () => {
  const ids = (p: string, n: number) => Array.from({ length: n }, (_, i) => p + i);
  const count = (r: string[]) => ['m', 'r', 'f'].map(k => r.filter(x => x.startsWith(k)).length);
  expect(count(cardRound({ missed: ids('m', 20), review: ids('r', 20), fresh: ids('f', 40) }, 16))).toEqual([8, 0, 8]);
  expect(count(cardRound({ missed: ids('m', 3), review: ids('r', 2), fresh: ids('f', 40) }, 16))).toEqual([3, 2, 11]);
  expect(count(cardRound({ missed: ids('m', 9), review: ids('r', 9), fresh: ids('f', 1) }, 16))).toEqual([9, 6, 1]);
  expect(cardRound({ missed: [], review: [], fresh: [] }, 16)).toEqual([]);
  const first = cardRound(deck(pack.cards, () => undefined), 16).map(id => pack.cards.find(c => c.id === id)!.book);
  expect(first.filter(b => b === 'tharoor')).toHaveLength(8);
});
test('review cards are ordered with lowest streak first', () => {
  const state: Record<string, CardData> = {
    R1: { last: 'missed', run: 0, right: 0, missed: 1 },
    R2: { last: 'right', run: 3, right: 3, missed: 0 },
    R4: { last: 'right', run: 1, right: 1, missed: 0 },
  };
  const d = deck(pack.cards, id => state[id]);
  expect(d.missed).toEqual(['R1']);
  expect(d.review).toEqual(['R4', 'R2']);
  expect(d.fresh).toHaveLength(125);
});
test('steps left in earlier units are listed without dates or minutes', () => {
  const none = () => false, all = () => true;
  expect(leftOver(pack, 1, none)).toEqual([]);
  expect(leftOver(pack, 2, none).map(x => ({ unit: x.unit.index, steps: x.steps }))).toEqual([{ unit: 1, steps: 8 }]);
  expect(leftOver(pack, 2, id => id !== stepId(1, 2)).map(x => ({ unit: x.unit.index, steps: x.steps }))).toEqual([{ unit: 1, steps: 1 }]);
  expect(leftOver(pack, 8, all)).toEqual([]);
});
test('an essay counts as written when ticked or when a sitting exists', () => {
  const e = pack.essays.find(x => x.key === 'u4:3')!;
  expect([isWritten(e, false, false), isWritten(e, true, false), isWritten(e, false, true)]).toEqual([false, true, true]);
});
test('manual exam stages cover single essay and full paper with 3 look-ups', () => {
  expect(examStages('one')).toEqual([{ name: 'plan', essay: 0 }, { name: 'write', essay: 0 }, { name: 'check', essay: 0 }]);
  expect(examStages('full')).toEqual([
    { name: 'plan', essay: 0 }, { name: 'write', essay: 0 }, { name: 'check', essay: 0 },
    { name: 'plan', essay: 1 }, { name: 'write', essay: 1 }, { name: 'check', essay: 1 },
  ]);
  expect(LOOKS).toBe(3);
});

const rec = (data: object, updated_at: number, dirty: boolean, kind: Rec['kind'] = 'attempt'): Rec => ({ kind, id: 'a', data, updated_at, dirty });
test('older work from the server never overwrites newer work here', () => expect(merge(rec({ t: 'new' }, 5, true), { kind: 'attempt', id: 'a', data: { t: 'old' }, updated_at: 4 })).toEqual([]));
test('newer work from the server replaces older work here', () => expect(merge(rec({ t: 'old' }, 4, false), { kind: 'attempt', id: 'a', data: { t: 'new' }, updated_at: 5 })).toEqual([rec({ t: 'new' }, 5, false)]));
test('unsent writing is kept as a copy when the server has something newer', () => {
  const [theirs, mine] = merge(rec({ t: 'mine' }, 4, true), { kind: 'attempt', id: 'a', data: { t: 'theirs' }, updated_at: 5 });
  expect(theirs).toMatchObject({ id: 'a', data: { t: 'theirs' }, dirty: false }); expect(mine).toMatchObject({ data: { t: 'mine', kept: true }, dirty: true }); expect(mine!.id).not.toBe('a');
});
test('a tick is not copied', () => expect(merge(rec({ done: true }, 4, true, 'step'), { kind: 'step', id: 'a', data: { done: false }, updated_at: 5 })).toHaveLength(1));

test('Find It asks for missed passages first, then unseen ones, then found ones', () => {
  const b = pack.more!.find.filter(f => f.book === 'begum'), none = () => undefined;
  const first = findRound(b, none); expect(first).toHaveLength(5);
  const state: Record<string, FindData> = { [first[0]!.id]: { last: 'found' }, [first[4]!.id]: { last: 'missed' } };
  const next = findRound(b, id => state[id]); expect(next[0]!.id).toBe(first[4]!.id); expect(next.map(f => f.id)).not.toContain(first[0]!.id);
});
test('unsent lesson answers are kept as a copy too', () => expect(merge(rec({ recall: ['mine'] }, 4, true, 'lesson'), { kind: 'lesson', id: 'a', data: { recall: ['theirs'] }, updated_at: 5 })).toHaveLength(2));
