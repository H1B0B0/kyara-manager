import { useEffect, useRef, useState } from 'react';

/**
 * Triggers a brief Material 3 Expressive wave pulse (~1200ms) whenever a numeric
 * metric changes by >= 1 after initial mount, or stays active while `active` is true.
 * Calm (false) on first paint and at rest.
 */
export function useProgressPulse(value: number, active = false, durationMs = 1200): boolean {
  const [pulsing, setPulsing] = useState(false);
  const prevRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (prevRef.current === null) {
      prevRef.current = value;
      return;
    }
    if (Math.abs(value - prevRef.current) >= 1) {
      prevRef.current = value;
      setPulsing(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setPulsing(false);
        timerRef.current = null;
      }, durationMs);
    } else {
      prevRef.current = value;
    }
  }, [value, durationMs]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  return Boolean(active || pulsing);
}
