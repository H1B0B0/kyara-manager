import { afterEach, describe, expect, it, vi } from 'vitest';
import { animateNumber, createFoilTilt } from '../src/renderer/useGameFeel';
import { observeNativeBounds } from '../src/renderer/native-bounds';

function frameClock() {
  const queue = new Map<number, FrameRequestCallback>();
  let id = 0;
  let time = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => time);
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    queue.set(++id, cb);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (handle: number) => queue.delete(handle));
  const tick = (ms: number) => {
    time += ms;
    const callbacks = Array.from(queue.values());
    queue.clear();
    callbacks.forEach((cb) => cb(time));
  };
  return { tick, queue };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Desktop motion', () => {
  it('coalesces pointer samples, clamps tilt and removes pending work and glare on cancellation', () => {
    const { tick, queue } = frameClock();
    const props = new Map<string, string>();
    const element = {
      isConnected: true,
      getBoundingClientRect: vi.fn(() => ({ left: 10, top: 10, width: 100, height: 100 })),
      style: { setProperty: props.set.bind(props), removeProperty: props.delete.bind(props) }
    };
    const tilt = createFoilTilt(7);
    const move = (clientX: number, clientY: number, pointerType = 'mouse') => tilt.onPointerMove({
      currentTarget: element, clientX, clientY, pointerType
    } as unknown as React.PointerEvent<HTMLElement>);

    move(40, 50, 'touch');
    expect(queue.size).toBe(0);
    move(40, 50);
    move(120, -5);
    expect(queue.size).toBe(1);
    tick(16);
    expect(element.getBoundingClientRect).toHaveBeenCalledTimes(1);
    expect(props.get('--ry')).toBe('7.00deg');
    expect(props.get('--rx')).toBe('7.00deg');
    expect(props.get('--mx')).toBe('100.0%');
    expect(props.get('--my')).toBe('0.0%');
    move(60, 60);
    tilt.onPointerCancel();
    expect(queue.size).toBe(0);
    expect(props.size).toBe(0);
    move(60, 60);
    element.isConnected = false;
    tick(16);
    expect(element.getBoundingClientRect).toHaveBeenCalledTimes(1);
    expect(props.size).toBe(0);
  });

  it('retargets from the displayed balance and stops rendering once the target is reached', () => {
    const { tick, queue } = frameClock();
    let display = 10;
    const update = vi.fn((value: number) => { display = value; });
    const stop = animateNumber(display, 110, 400, update);
    tick(80);
    expect(display).toBeGreaterThan(10);
    expect(display).toBeLessThan(110);
    const interrupted = display;
    stop();
    expect(queue.size).toBe(0);
    animateNumber(display, 15, 400, update);
    tick(10);
    expect(display).toBeLessThan(interrupted);
    tick(390);
    expect(display).toBe(15);
    expect(queue.size).toBe(0);
    expect(update).toHaveBeenCalledTimes(3);
  });

  it('avoids repeated native layouts and never flashes a hidden view when switching observers', () => {
    const win = new EventTarget();
    vi.stubGlobal('window', win);
    let notify: () => void;
    const disconnect = vi.fn();
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { notify = callback; }
      observe() {}
      disconnect = disconnect;
    });
    const rect = { left: 20, top: 40, width: 500, height: 720 };
    const host = { getBoundingClientRect: () => rect } as unknown as HTMLElement;
    const publish = vi.fn();
    const stop = observeNativeBounds(host, publish);
    notify();
    win.dispatchEvent(new Event('resize'));
    expect(publish).toHaveBeenCalledTimes(1);
    rect.width = 700;
    notify();
    expect(publish).toHaveBeenLastCalledWith({ x: 20, y: 40, width: 700, height: 720 });
    stop();
    expect(disconnect).toHaveBeenCalledOnce();
    rect.width = 820;
    win.dispatchEvent(new Event('resize'));
    expect(publish).toHaveBeenCalledTimes(2);
    const stopExpanded = observeNativeBounds(host, publish);
    expect(publish).not.toHaveBeenCalledWith(null);
    rect.height = 0;
    notify();
    notify();
    expect(publish).toHaveBeenLastCalledWith(null);
    expect(publish).toHaveBeenCalledTimes(4);
    stopExpanded();
  });
});
