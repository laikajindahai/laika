import * as React from "react";

// The hooks used by the shared modules (store, notifications, listings...). Those modules also run on the
// server inside route handlers, where React's server build has no client hooks and a direct import is
// refused. The hooks are only ever called in the browser.
export const useEffect = React.useEffect;
export const useMemo = React.useMemo;
export const useState = React.useState;
export const useSyncExternalStore = React.useSyncExternalStore;
