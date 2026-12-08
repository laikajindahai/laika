import { useEffect, useState } from "react";

// Google can load the script and then refuse the key. It then draws its own error panel in the map
// (and does not always flag a failure). Watch for that panel, and for the global auth hook, so the
// app can quietly switch to the OpenStreetMap map instead of showing Google's error.
//
// Pass the map's container element from state (`ref={setEl}`), so the watcher attaches when the
// element actually mounts, not only on the first render.
export function useMapFailure(el: HTMLElement | null): boolean {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const w = window as unknown as { gm_authFailure?: () => void };
    const previous = w.gm_authFailure;
    w.gm_authFailure = () => {
      setFailed(true);
      previous?.();
    };

    let observer: MutationObserver | null = null;
    if (el) {
      const check = () => {
        if (el.querySelector(".gm-err-container, .gm-err-message")) setFailed(true);
      };
      observer = new MutationObserver(check);
      observer.observe(el, { childList: true, subtree: true });
      check();
    }
    return () => {
      observer?.disconnect();
      w.gm_authFailure = previous;
    };
  }, [el]);

  return failed;
}
