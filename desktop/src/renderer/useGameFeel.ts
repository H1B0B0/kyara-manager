import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from './motion';

/** Only the last pointer sample of a frame should trigger a layout read and style writes. */
export function createFoilTilt(maxDeg: number) {
  let el: HTMLElement | null = null;
  let frame: number | null = null;
  let x = 0;
  let y = 0;
  const draw = () => {
    frame = null;
    if (!el?.isConnected) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const px = Math.min(1, Math.max(0, (x - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (y - rect.top) / rect.height));
    el.style.setProperty('--rx', `${((1 - 2 * py) * maxDeg).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${((2 * px - 1) * maxDeg).toFixed(2)}deg`);
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    el.style.setProperty('--foil-o', '1');
  };
  const reset = () => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    if (!el) return;
    for (const prop of ['--rx', '--ry', '--mx', '--my', '--foil-o']) el.style.removeProperty(prop);
    el = null;
  };
  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    if (el !== e.currentTarget) reset();
    el = e.currentTarget;
    x = e.clientX;
    y = e.clientY;
    if (frame === null) frame = requestAnimationFrame(draw);
  };
  return { onPointerMove, onPointerLeave: reset, onPointerCancel: reset };
}

export function useFoilTilt({ maxDeg = 5, enabled = true } = {}) {
  const reduced = useReducedMotion();
  const active = enabled && !reduced;
  const tilt = useMemo(() => active ? createFoilTilt(maxDeg) : null, [active, maxDeg]);
  useLayoutEffect(() => tilt?.onPointerLeave, [tilt]);
  return tilt;
}

/** Start at the last displayed number, including when a new update interrupts this one. */
export function animateNumber(from: number, target: number, duration: number, update: (value: number) => void) {
  const start = performance.now();
  let current = from;
  let frame: number;
  const step = (now: number) => {
    const t = Math.max(0, Math.min(1, (now - start) / duration));
    const next = t === 1 ? target : Math.round(target + (from - target) * (1 - t) ** 5);
    if (current !== next) {
      current = next;
      update(next);
    }
    if (current !== target) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}

/** A missing balance is unsynced, so the first real balance isn't reported as a gain. */
export function useAnimatedNumber(target: number | null, { duration = 420 } = {}) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(target ?? 0);
  const [delta, setDelta] = useState<number | null>(null);
  const prevTargetRef = useRef(target);
  const displayRef = useRef(display);

  useLayoutEffect(() => {
    const prev = prevTargetRef.current;
    prevTargetRef.current = target;
    const update = (value: number) => {
      displayRef.current = value;
      setDisplay(value);
    };

    // An interrupted frame or flash must settle even if only the preference changed.
    if (reduced || duration <= 0 || target === null || prev === null || prev === target) {
      update(target ?? 0);
      setDelta(null);
      return;
    }

    const gain = target - prev;
    setDelta(gain > 0 ? gain : null);
    const timer = gain > 0 ? window.setTimeout(() => setDelta(null), 880) : null;
    const stop = animateNumber(displayRef.current, target, duration, update);
    return () => {
      stop();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [target, duration, reduced]);

  return { display, delta, isFlashing: delta !== null };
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

/** Briefly highlight a metric change, or keep it active during a running operation. */
export function useProgressPulse(value: number, active = false, durationMs = 1200): boolean {
  const reduced = useReducedMotion();
  const [pulsing, setPulsing] = useState(false);
  const prevRef = useRef(value);

  useEffect(() => {
    const changed = Math.abs(value - prevRef.current) >= 1;
    prevRef.current = value;
    if (reduced || !changed) {
      setPulsing(false);
      return;
    }
    setPulsing(true);
    const timer = window.setTimeout(() => setPulsing(false), durationMs);
    return () => window.clearTimeout(timer);
  }, [value, durationMs, reduced]);

  return !reduced && (active || pulsing);
}
