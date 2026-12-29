// The sound at each change of stage, and keeping the screen awake while the exam clock runs.
let audio: AudioContext | null = null;
/** Browsers allow sound only after a tap, so this is called from the Start button. */
export function allowSound() { try { audio ??= new AudioContext(); void audio.resume(); } catch { /* no sound on this device */ } }
export function chime(times = 2) {
  navigator.vibrate?.(Array.from({ length: times * 2 - 1 }, (_, i) => i % 2 ? 150 : 350));
  if (!audio) return;
  void audio.resume();
  for (let i = 0; i < times; i++) {
    const t = audio.currentTime + i * 0.7, osc = audio.createOscillator(), gain = audio.createGain();
    osc.frequency.value = 660; osc.type = 'sine';
    gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(0.5, t + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    osc.connect(gain).connect(audio.destination); osc.start(t); osc.stop(t + 0.62);
  }
}
/** Asks the phone to stay awake. Asks again each time the app comes back, because the phone drops the request when it is hidden. */
export function stayAwake(report: (ok: boolean) => void) {
  let lock: WakeLockSentinel | null = null, over = false;
  const ask = async () => {
    if (over || document.hidden || (lock && !lock.released)) return;
    try {
      if (!navigator.wakeLock) throw new Error('not supported');
      const l = await navigator.wakeLock.request('screen');
      if (over) return void l.release();
      lock = l; report(true); l.addEventListener('release', () => { if (!over && !document.hidden) void ask(); });
    } catch { report(false); }
  };
  void ask(); document.addEventListener('visibilitychange', ask);
  return () => { over = true; document.removeEventListener('visibilitychange', ask); void lock?.release(); };
}
