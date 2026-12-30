import { createContext, useContext, useLayoutEffect, useState, type PropsWithChildren } from 'react';

const ReducedMotion = createContext(false);
const mediaQuery = '(prefers-reduced-motion: reduce)';

/** Subscribe once for the whole window, including large galleries and mini mode. */
export function DesktopMotionProvider({ children }: PropsWithChildren) {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && Boolean(window.matchMedia?.(mediaQuery).matches)
  );
  useLayoutEffect(() => {
    const preference = window.matchMedia?.(mediaQuery);
    let windowVisible = true;
    const sync = () => {
      const hidden = !windowVisible || document.visibilityState === 'hidden';
      document.documentElement.classList.toggle('km-window-hidden', hidden);
      setReduced(hidden || Boolean(preference?.matches));
    };
    const unsubscribe = window.kyaraDesktop?.onWindowVisibilityChanged?.((visible) => {
      windowVisible = visible;
      sync();
    });
    document.addEventListener('visibilitychange', sync);
    preference?.addEventListener('change', sync);
    sync();
    return () => {
      unsubscribe?.();
      document.removeEventListener('visibilitychange', sync);
      preference?.removeEventListener('change', sync);
      document.documentElement.classList.remove('km-window-hidden');
    };
  }, []);

  return <ReducedMotion.Provider value={reduced}>{children}</ReducedMotion.Provider>;
}

export function useReducedMotion() {
  return useContext(ReducedMotion);
}
