// Decides what happens when this device and the server disagree. Newer work is never overwritten, and older writing is never thrown away.
import type { Rec } from './types.ts';

export interface Remote { kind: Rec['kind']; id: string; data: any; updated_at: number }
const WRITING = new Set(['attempt', 'mark', 'lesson', 'practice']);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Returns the records to store on this device. An empty list means that nothing changes. */
export function merge(local: Rec | undefined, remote: Remote): Rec[] {
  const theirs: Rec = { kind: remote.kind, id: remote.id, data: remote.data, updated_at: Number(remote.updated_at), dirty: false };
  if (!local) return [theirs];
  if (theirs.updated_at < local.updated_at) return [];
  if (theirs.updated_at === local.updated_at) return local.dirty ? [{ ...local, dirty: false }] : [];
  // The server has something newer. If this device has writing that was never sent, keep it as a separate copy.
  if (local.dirty && WRITING.has(local.kind) && !same(local.data, theirs.data))
    return [theirs, { ...local, id: `${local.id.split('~')[0]}~${local.updated_at.toString(36)}`, data: { ...local.data, kept: true }, dirty: true }];
  return [theirs];
}
