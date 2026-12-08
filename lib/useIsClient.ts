import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

// False on the server and during hydration, true afterwards. Use it to keep browser-only code
// (maps, localStorage, speech) from running during server render.
export function useIsClient(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
