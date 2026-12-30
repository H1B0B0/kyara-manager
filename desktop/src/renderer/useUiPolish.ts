import { useEffect, useLayoutEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Escape dismissal, Tab focus trapping, and focus restoration for accessible modal dialogs. */
export function useDialogA11y(onClose: () => void, active = true) {
  const containerRef = useRef<any>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    const prevFocused = document.activeElement as HTMLElement | null;
    const el = containerRef.current as HTMLElement | null;
    if (el && !el.contains(document.activeElement)) {
      el.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)?.focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !containerRef.current) return;
      const items = Array.from(
        (containerRef.current as HTMLElement).querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      prevFocused?.focus?.();
    };
  }, [active]);

  return containerRef;
}

/** Keep a single selection pill aligned when labels, font metrics or window size change. */
export function useSlidingTabIndicator(activeKey: string | null) {
  const navRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav || !activeKey) return;
    const tabs = nav.querySelectorAll<HTMLElement>('[role="tab"]');
    const btn = nav.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!btn) return;
    const update = () => {
      const { offsetLeft: left, offsetWidth: width } = btn;
      nav.style.setProperty('--ind-x', `${left}px`);
      nav.style.setProperty('--ind-w', `${width}px`);
      nav.dataset.indicator = 'ready';
      if (left < nav.scrollLeft || left + width > nav.scrollLeft + nav.clientWidth) {
        btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    };
    update();
    const obs = new ResizeObserver(update);
    obs.observe(nav);
    tabs.forEach((tab) => obs.observe(tab));
    return () => obs.disconnect();
  }, [activeKey]);

  return navRef;
}
