import { useCallback, useEffect, useRef, useState } from 'react';

/** Tracks the user's reduced-motion OS preference reactively. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return reduced;
}

/**
 * GPU-composited pointer-tracked 3D foil tilt. Writes CSS custom properties
 * (`--rx`, `--ry`, `--mx`, `--my`, `--foil-o`) directly on the element via rAF
 * with zero React re-renders.
 */
export function useFoilTilt<T extends HTMLElement = HTMLElement>({ maxDeg = 5, enabled = true } = {}) {
  const ref = useRef<T>(null);
  const rafRef = useRef<number | null>(null);
  const reduced = useReducedMotion();
  const active = enabled && !reduced;

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const onPointerMove = useCallback(
    (e: React.PointerEvent<T>) => {
      if (!active) return;
      const el = ref.current;
      if (!el) return;
      const clientX = e.clientX;
      const clientY = e.clientY;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const px = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        const py = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
        const ry = (px - 0.5) * 2 * maxDeg;
        const rx = (0.5 - py) * 2 * maxDeg;
        el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
        el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
        el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
        el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
        el.style.setProperty('--foil-o', '1');
      });
    },
    [active, maxDeg]
  );

  const onPointerLeave = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--foil-o', '0');
  }, []);

  return { ref, onPointerMove, onPointerLeave };
}

/**
 * Smooth rolling odometer counter with positive delta flash. Bypasses animation
 * on initial mount / first sync and under reduced motion.
 */
export function useAnimatedNumber(target: number, { duration = 420 } = {}) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState<number>(target);
  const [delta, setDelta] = useState<number | null>(null);
  const [isFlashing, setIsFlashing] = useState(false);
  const prevTargetRef = useRef<number>(target);
  const displayRef = useRef<number>(target);
  const mountedRef = useRef(false);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      prevTargetRef.current = target;
      displayRef.current = target;
      setDisplay(target);
      return;
    }

    const prev = prevTargetRef.current;
    prevTargetRef.current = target;
    if (prev === target) return;

    const diff = target - prev;
    let flashTimer: number | null = null;
    if (diff > 0) {
      setDelta(diff);
      setIsFlashing(true);
      flashTimer = window.setTimeout(() => {
        setIsFlashing(false);
        setDelta(null);
      }, 880);
    } else {
      setIsFlashing(false);
      setDelta(null);
    }

    if (reduced || duration <= 0) {
      displayRef.current = target;
      setDisplay(target);
      return () => {
        if (flashTimer !== null) window.clearTimeout(flashTimer);
      };
    }

    const from = displayRef.current;
    const start = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 5);
      const next = Math.round(from + (target - from) * eased);
      displayRef.current = next;
      setDisplay(next);
      if (t < 1) rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      if (flashTimer !== null) window.clearTimeout(flashTimer);
    };
  }, [target, duration, reduced]);

  return { display, delta, isFlashing };
}

function formatCountdownMs(diffMs: number, readyLabel: string): string {
  if (diffMs <= 0) return readyLabel;
  const totalSec = Math.ceil(diffMs / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  if (totalSec < 600) {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
  }
  const mins = Math.ceil(totalSec / 60);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

/** Live ticking countdown for the next free Kyara booster pack. */
export function useLiveCountdown(nextFreeAt: number | null, readyLabel = 'Prêt'): string | null {
  const [label, setLabel] = useState<string | null>(() =>
    nextFreeAt ? formatCountdownMs(nextFreeAt - Date.now(), readyLabel) : null
  );

  useEffect(() => {
    if (!nextFreeAt || !Number.isFinite(nextFreeAt)) {
      setLabel(null);
      return;
    }
    let timerId: number | null = null;
    const tick = () => {
      const diff = nextFreeAt - Date.now();
      setLabel(formatCountdownMs(diff, readyLabel));
      if (diff <= 0) return;
      const delay = diff < 600_000 ? 1000 : 30_000;
      timerId = window.setTimeout(tick, delay);
    };
    tick();
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [nextFreeAt, readyLabel]);

  return label;
}

/**
 * Triggers a brief Material 3 Expressive wave pulse (~1200ms) whenever a numeric
 * metric changes by >= 1 after initial mount, or while `active` is true.
 */
export function useProgressPulse(value: number, active = false, durationMs = 1200): boolean {
  const reduced = useReducedMotion();
  const [pulsing, setPulsing] = useState(false);
  const prevRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (prevRef.current === null) {
      prevRef.current = value;
      return;
    }
    if (!reduced && Math.abs(value - prevRef.current) >= 1) {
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
  }, [value, durationMs, reduced]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  return !reduced && Boolean(active || pulsing);
}
