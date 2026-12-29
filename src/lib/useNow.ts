import { useEffect, useState } from 'react';
import { dateOf } from './rules.ts';
/** The real time, read again every `every` milliseconds and whenever the phone wakes. Nothing here counts ticks. */
export function useNow(every: number) {
  const [now, set] = useState(Date.now);
  useEffect(() => {
    const f = () => set(Date.now()), t = setInterval(f, every);
    document.addEventListener('visibilitychange', f); addEventListener('focus', f); addEventListener('pageshow', f);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); removeEventListener('focus', f); removeEventListener('pageshow', f); };
  }, [every]);
  return now;
}
export const useToday = () => dateOf(useNow(20_000));
