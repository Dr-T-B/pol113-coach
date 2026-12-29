import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { findRound, lessonOpen, addDays, canSeeQuestion, canUseOnePm, countdown, dateOf, daysBetween, deck, homeDate, isMarked, LOOKS, mapsWait, markCard, notesWait, onePm, stageAt, stages, timeOf } from '../../src/lib/rules.ts';
import { merge } from '../../src/lib/merge.ts';
import type { CardData, FindData, MarkData, Pack, Rec } from '../../src/lib/types.ts';

const pack = JSON.parse(readFileSync(new URL('../../server/pack.json', import.meta.url), 'utf8')) as Pack;
const q = (id: string) => pack.questions.find(x => x.id === id)!;
const marked = (essay: string): MarkData => ({ essay, made: '', grades: {}, targets: [], done: true });

test('the date is London’s, wherever the phone thinks it is', () => {
  expect(dateOf(Date.parse('2026-12-30T23:59:59Z'))).toBe('2026-12-30');
  expect(dateOf(Date.parse('2026-12-31T00:00:00Z'))).toBe('2026-12-31');
  expect(dateOf(onePm('2027-01-07'))).toBe('2027-01-07');
  expect(timeOf(onePm('2027-01-07'))).toBe('1:00pm');
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(daysBetween('2026-12-30', '2027-01-07')).toBe(8);
});
test('Today opens on the right day before, during and after the programme', () => {
  expect(homeDate(pack, '2026-12-29')).toBe('2026-12-30');
  expect(homeDate(pack, '2027-01-03')).toBe('2027-01-03');
  expect(homeDate(pack, '2027-01-07')).toBe('2027-01-07');
  expect(homeDate(pack, '2027-02-01')).toBe('2027-01-07');
});
test('reserved questions stay hidden until their day', () => {
  for (const id of ['Q1-06', 'Q1-08', 'Q1-10']) { expect(canSeeQuestion(q(id), '2027-01-03')).toBe(false); expect(canSeeQuestion(q(id), '2027-01-04')).toBe(true); }
  for (const id of ['Q1-02', 'Q2-03']) { expect(canSeeQuestion(q(id), '2027-01-05')).toBe(false); expect(canSeeQuestion(q(id), '2027-01-06')).toBe(true); }
  expect(pack.questions.filter(x => canSeeQuestion(x, '2026-12-30'))).toHaveLength(22);
});
test('notes on the two practice plans wait: one for its marked essay, one for 4 January', () => {
  expect(notesWait(pack, q('Q2-00'), '2026-12-30', [])).toEqual({ why: 'day', date: '2027-01-02' });
  expect(notesWait(pack, q('Q2-00'), '2027-01-02', [])).toMatchObject({ why: 'mark' });
  expect(notesWait(pack, q('Q2-00'), '2027-01-02', [marked('2027-01-02:3')])).toBeNull();
  expect(notesWait(pack, q('Q2-00'), '2027-01-01', [marked('2027-01-02:3')])).toMatchObject({ why: 'day' });
  expect(notesWait(pack, q('Q1-01'), '2027-01-03', [])).toEqual({ why: 'day', date: '2027-01-04' });
  expect(notesWait(pack, q('Q1-01'), '2027-01-04', [])).toBeNull();
  expect(notesWait(pack, q('Q1-04'), '2026-12-30', [])).toBeNull();
});
test('lines of argument wait for the timed essay on their own book', () => {
  expect(mapsWait(pack, 'begum', '2027-01-02', [])).toMatchObject({ why: 'mark' });
  expect(mapsWait(pack, 'begum', '2027-01-02', [marked('2027-01-02:3')])).toBeNull();
  expect(mapsWait(pack, 'tharoor', '2027-01-03', [marked('2027-01-02:3')])).toMatchObject({ why: 'mark' });
  expect(mapsWait(pack, 'tharoor', '2027-01-03', [marked('2027-01-03:4')])).toBeNull();
  expect(isMarked([{ ...marked('x'), done: false }], 'x')).toBe(false);
});
test('a missed card comes back the next day, and a right one later', () => {
  const missed = markCard(undefined, false, '2026-12-31');
  expect(missed).toMatchObject({ last: 'missed', due: '2027-01-01' });
  const right = markCard(missed, true, '2027-01-01');
  expect(right).toMatchObject({ last: 'right', due: '2027-01-03', right: 1, missed: 1 });
  expect(markCard(right, true, '2027-01-03').due).toBe('2027-01-06');
  expect(markCard(undefined, false, '2027-01-06').due).toBeNull();
});
test('getting a card right later the same day does not cancel tomorrow’s return', () => {
  const missed = markCard(undefined, false, '2026-12-31');
  expect(markCard(missed, true, '2026-12-31')).toMatchObject({ last: 'missed', due: '2027-01-01' });
});
test('new cards arrive on the day their chapter is taught, for both books', () => {
  const none = () => undefined;
  expect(deck(pack.cards, none, '2026-12-30').fresh).toHaveLength(0);
  const first = deck(pack.cards, none, '2026-12-31').fresh.map(id => pack.cards.find(c => c.id === id)!);
  expect(new Set(first.map(c => c.book + c.chapter))).toEqual(new Set(['begum0', 'begum1', 'begum2', 'tharoor1', 'tharoor2']));
  expect(deck(pack.cards, none, '2027-01-03').fresh).toHaveLength(128);
  const state: Record<string, CardData> = { R1: markCard(undefined, false, '2026-12-31'), R2: markCard(undefined, true, '2026-12-31') };
  expect(deck(pack.cards, id => state[id], '2027-01-01').missed).toEqual(['R1']);
  expect(deck(pack.cards, id => state[id], '2027-01-02').review).toEqual(['R2']);
});
test('the full paper runs from 1pm to 4pm with a hard change at 2:30', () => {
  const s = stages('full', onePm('2027-01-05'));
  expect(s.map(x => `${timeOf(x.from)}-${timeOf(x.to)} ${x.name} ${x.essay}`)).toEqual(['1:00pm-1:10pm plan 0', '1:10pm-2:20pm write 0', '2:20pm-2:30pm check 0', '2:30pm-2:40pm plan 1', '2:40pm-3:50pm write 1', '3:50pm-4:00pm check 1']);
  expect(stageAt(s, Date.parse('2027-01-05T14:29:59.999Z'))).toBe(2);
  expect(stageAt(s, Date.parse('2027-01-05T14:30:00Z'))).toBe(3);
  expect(stageAt(s, Date.parse('2027-01-05T16:00:00Z'))).toBe(-1);
  expect(stages('one', 0).at(-1)!.to).toBe(90 * 60_000);
  expect(LOOKS).toBe(3);
});
test('the countdown never shows zero early', () => {
  expect(countdown(600_000)).toBe('10:00'); expect(countdown(1)).toBe('0:01'); expect(countdown(0)).toBe('0:00'); expect(countdown(-5)).toBe('0:00'); expect(countdown(70 * 60_000)).toBe('1:10:00');
});
test('1pm can be chosen only until ten past', () => {
  expect(canUseOnePm(Date.parse('2027-01-05T13:09:59Z'))).toBe(true); expect(canUseOnePm(Date.parse('2027-01-05T13:10:00Z'))).toBe(false);
});

const rec = (data: object, updated_at: number, dirty: boolean, kind: Rec['kind'] = 'attempt'): Rec => ({ kind, id: 'a', data, updated_at, dirty });
test('older work from the server never overwrites newer work here', () => expect(merge(rec({ t: 'new' }, 5, true), { kind: 'attempt', id: 'a', data: { t: 'old' }, updated_at: 4 })).toEqual([]));
test('newer work from the server replaces older work here', () => expect(merge(rec({ t: 'old' }, 4, false), { kind: 'attempt', id: 'a', data: { t: 'new' }, updated_at: 5 })).toEqual([rec({ t: 'new' }, 5, false)]));
test('unsent writing is kept as a copy when the server has something newer', () => {
  const [theirs, mine] = merge(rec({ t: 'mine' }, 4, true), { kind: 'attempt', id: 'a', data: { t: 'theirs' }, updated_at: 5 });
  expect(theirs).toMatchObject({ id: 'a', data: { t: 'theirs' }, dirty: false }); expect(mine).toMatchObject({ data: { t: 'mine', kept: true }, dirty: true }); expect(mine!.id).not.toBe('a');
});
test('a tick is not copied', () => expect(merge(rec({ done: true }, 4, true, 'step'), { kind: 'step', id: 'a', data: { done: false }, updated_at: 5 })).toHaveLength(1));

test('lessons open on their own day', () => {
  const open = (d: string) => pack.lessons.filter(l => lessonOpen(l, d)).length;
  expect([open('2026-12-29'), open('2026-12-30'), open('2026-12-31'), open('2027-01-01'), open('2027-01-04')]).toEqual([0, 2, 7, 12, 18]);
});
test('Find It asks for missed passages first, then new ones, and only from chapters she has reached', () => {
  const b = pack.more!.find.filter(f => f.book === 'begum'), none = () => undefined;
  expect(findRound(b, none, '2026-12-30')).toHaveLength(0);
  const first = findRound(b, none, '2026-12-31'); expect(first).toHaveLength(5); expect(first.every(f => f.from <= '2026-12-31')).toBe(true);
  const state: Record<string, FindData> = { [first[0]!.id]: { last: 'found', secs: 30, on: '' }, [first[4]!.id]: { last: 'missed', secs: null, on: '' } };
  const next = findRound(b, id => state[id], '2026-12-31'); expect(next[0]!.id).toBe(first[4]!.id); expect(next.map(f => f.id)).not.toContain(first[0]!.id);
});
test('unsent lesson answers are kept as a copy too', () => expect(merge(rec({ recall: ['mine'] }, 4, true, 'lesson'), { kind: 'lesson', id: 'a', data: { recall: ['theirs'] }, updated_at: 5 })).toHaveLength(2));
