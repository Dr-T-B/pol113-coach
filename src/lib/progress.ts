import { stepId } from './rules.ts';
import { store } from './store.ts';
import type { Step } from './types.ts';
export const isDone = (id: string) => Boolean(store.get<{ done: boolean }>('step', id)?.done);
export const setDone = (id: string, done: boolean) => store.set('step', id, { done });
/** Ticks the steps on Today that this piece of work completes. */
export function tick(match: (s: Step, date: string) => boolean) {
  for (const d of store.pack?.days ?? []) d.steps.forEach((s, i) => { const id = stepId(d.date, i); if (match(s, d.date) && !isDone(id)) setDone(id, true); });
}
