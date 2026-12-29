// The sound at each change of stage, and keeping the screen awake while the exam clock runs.
import { useSyncExternalStore } from 'react';

// What the screens may need to say: whether the clock can be heard, and whether the screen will stay on.
let state = { sound: false, awake: true };
const listeners = new Set<() => void>();
const update = (p: Partial<typeof state>) => { state = { ...state, ...p }; for (const f of listeners) f(); };
export const useSignal = () => useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f); }; }, () => state);

let audio: AudioContext | null = null;
/** Browsers allow sound only after a click or a key press, so this is called from the Start button, and again after a reload. */
export function allowSound() {
  try {
    if (!audio) { const a = audio = new AudioContext(), tell = () => update({ sound: a.state === 'running' }); a.addEventListener('statechange', tell); tell(); }
    void audio.resume().catch(() => {});
  } catch { /* no sound on this device */ }
}
export function chime(times = 2) {
  navigator.vibrate?.(Array.from({ length: times * 2 - 1 }, (_, i) => i % 2 ? 150 : 350));
  const a = audio; if (!a) return;
  const play = () => {
    for (let i = 0; i < times; i++) {
      const t = a.currentTime + i * 0.7, osc = a.createOscillator(), gain = a.createGain();
      osc.frequency.value = 660; osc.type = 'sine';
      gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(0.5, t + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      osc.connect(gain).connect(a.destination); osc.start(t); osc.stop(t + 0.62);
    }
  };
  if (a.state === 'running') { play(); return; }
  // A sound that was blocked must not arrive minutes later, when it would mean the wrong thing.
  const asked = Date.now();
  void a.resume().then(() => { if (Date.now() - asked < 5000) play(); }, () => {});
}
/** Asks the device to stay awake. Asks again each time the app comes back, because the request is dropped when the app is hidden. */
export function stayAwake() {
  let lock: WakeLockSentinel | null = null, over = false;
  const ask = async () => {
    if (over || document.hidden || (lock && !lock.released)) return;
    try {
      if (!navigator.wakeLock) throw new Error('not supported');
      const l = await navigator.wakeLock.request('screen');
      if (over) return void l.release();
      lock = l; update({ awake: true }); l.addEventListener('release', () => { if (!over && !document.hidden) void ask(); });
    } catch { update({ awake: false }); }
  };
  void ask(); document.addEventListener('visibilitychange', ask);
  return () => { over = true; document.removeEventListener('visibilitychange', ask); void lock?.release(); };
}
