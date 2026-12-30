import type { ViewportBounds } from '../shared/types';

/** ResizeObserver and window.resize often report the same frame. Only send new bounds to Electron. */
export function observeNativeBounds(host: HTMLElement, publish: (bounds: ViewportBounds | null) => void) {
  let last: ViewportBounds | null | undefined;
  const measure = () => {
    const { left: x, top: y, width, height } = host.getBoundingClientRect();
    if (width <= 120 || height <= 120) {
      if (last !== null) publish(null);
      last = null;
      return;
    }
    if (last && last.x === x && last.y === y && last.width === width && last.height === height) return;
    last = { x, y, width, height };
    publish(last);
  };
  measure();
  const observer = new ResizeObserver(measure);
  observer.observe(host);
  window.addEventListener('resize', measure);
  return () => {
    // The owner handles dismissal. Replacing an observer during expansion must not hide the view.
    observer.disconnect();
    window.removeEventListener('resize', measure);
  };
}
