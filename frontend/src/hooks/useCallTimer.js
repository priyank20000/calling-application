import { useEffect } from 'react';

// Ticks a seconds counter once per second while phase is 'active'.
export function useCallTimer(phase, seconds, setSeconds) {
  useEffect(() => {
    if (phase !== 'active') return;
    const timer = setInterval(() => setSeconds(v => v + 1), 1000);
    return () => clearInterval(timer);
  }, [phase, setSeconds, seconds === 0]);
}
