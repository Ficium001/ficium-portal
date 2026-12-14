import { useEffect } from "react";

// Counted, so stacked pop-ups (a member picker over a modal) unlock only when the last closes.
let locks = 0;
let saved = "";

/** Stop the page behind an open pop-up from scrolling; the pop-up scrolls instead. */
export function useBodyScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    if (locks === 0) {
      saved = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    locks += 1;
    return () => {
      locks -= 1;
      if (locks === 0) document.body.style.overflow = saved;
    };
  }, [active]);
}
