// The smallest useful wrapper around IndexedDB: two boxes, one for single values and one for her work.
const NAME = 'pol113';
let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  return opening ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('recs'); };
    r.onsuccess = () => {
      // Safari can drop the connection while the app is in the background. Open it again next time.
      r.result.onclose = () => { opening = null; };
      resolve(r.result);
    };
    r.onerror = () => { opening = null; reject(r.error); };
  });
}

async function run<T>(box: 'kv' | 'recs', mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const attempt = async () => {
    const db = await open();
    return new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(box, mode), req = work(tx.objectStore(box));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  };
  try { return await attempt(); } catch (e) {
    if (e instanceof DOMException && e.name === 'InvalidStateError') { opening = null; return attempt(); }
    throw e;
  }
}

export const disk = {
  get: <T>(key: string) => run<T>('kv', 'readonly', s => s.get(key) as IDBRequest<T>),
  put: (key: string, value: unknown) => run('kv', 'readwrite', s => { s.put(value, key); }),
  records: <T>() => run<T[]>('recs', 'readonly', s => s.getAll() as IDBRequest<T[]>),
  putRecords: (list: [string, unknown][]) => run('recs', 'readwrite', s => { for (const [k, v] of list) s.put(v, k); }),
  async clear() { await run('kv', 'readwrite', s => { s.clear(); }); await run('recs', 'readwrite', s => { s.clear(); }); },
};
