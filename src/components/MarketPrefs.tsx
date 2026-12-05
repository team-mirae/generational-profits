"use client";
/** Up/down colour convention: global (green up) or Korean (red up). Stored per browser. */
import { useEffect, useSyncExternalStore, type ReactNode } from "react";

export type Convention = "global" | "kr";
const KEY = "gp.convention";
const listeners = new Set<() => void>();

function read(): Convention {
  try { return localStorage.getItem(KEY) === "kr" ? "kr" : "global"; } catch { return "global"; }
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => { listeners.delete(fn); window.removeEventListener("storage", fn); };
}
function write(c: Convention) {
  try { localStorage.setItem(KEY, c); } catch { /* storage unavailable */ }
  for (const fn of listeners) fn();
}

export function useMarketPrefs() {
  const convention = useSyncExternalStore(subscribe, read, () => "global" as Convention);
  return { convention, setConvention: write };
}

/** Mirrors the convention onto <html data-gp-conv>, where the colour variables switch. */
export function MarketPrefsProvider({ children }: { children: ReactNode }) {
  const { convention } = useMarketPrefs();
  useEffect(() => { document.documentElement.dataset.gpConv = convention; }, [convention]);
  return <>{children}</>;
}
