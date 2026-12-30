import { stepId } from './rules.ts';
import { store } from './store.ts';
import type { Step } from './types.ts';
export const isDone = (id: string) => Boolean(store.get<{ done: boolean }>('step', id)?.done);
export const setDone = (id: string, done: boolean) => store.set('step', id, { done });
/** Ticks the steps on Plan that this piece of work completes. */
export function tick(match: (s: Step, unit: number) => boolean) {
  for (const u of store.pack?.units ?? []) u.steps.forEach((s, i) => { const id = stepId(u.index, i); if (match(s, u.index) && !isDone(id)) setDone(id, true); });
}
