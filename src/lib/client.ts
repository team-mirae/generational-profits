"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

const TOKEN_KEY = "gp.apiToken";

const tokenListeners = new Set<() => void>();
/** The saved token, as React state. */
export function useToken(): string | null {
  return useSyncExternalStore(
    (fn) => { tokenListeners.add(fn); return () => tokenListeners.delete(fn); },
    getToken,
    () => null,
  );
}

export function getToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
export function setToken(t: string | null) {
  try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch { /* storage unavailable */ }
  for (const fn of tokenListeners) fn();
}

export class ApiFailure extends Error {
  constructor(public code: string, message: string, public status: number, public body?: unknown) { super(message); }
}

/** Calls the app's own JSON API (/api/v1). */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers: { ...(init.body ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    cache: "no-store",
  });
  const body = await res.json().catch(() => null);
  if (!res.ok && res.status !== 422) throw new ApiFailure(body?.error?.code ?? "http", body?.error?.message ?? `${res.status}`, res.status, body);
  return body as T;
}

/** Polls a GET endpoint. Keeps the last good data while a refresh is in flight or fails. */
export function usePoll<T>(path: string | null, everyMs: number) {
  // State is tagged with the path it belongs to, so switching paths shows nothing stale.
  const [state, setState] = useState<{ path: string | null; data: T | null; error: string | null; done: boolean }>({ path, data: null, error: null, done: false });
  const gen = useRef(0);

  const load = useCallback(async () => {
    if (!path) return;
    const g = gen.current;
    try {
      const d = await api<T>(path);
      if (g === gen.current) setState({ path, data: d, error: null, done: true });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (g === gen.current) setState((s) => ({ path, data: s.path === path ? s.data : null, error: msg, done: true }));
    }
  }, [path]);

  useEffect(() => {
    gen.current++;
    const first = setTimeout(() => void load(), 0);
    const t = everyMs ? setInterval(() => { if (document.visibilityState === "visible") void load(); }, everyMs) : undefined;
    return () => { clearTimeout(first); clearInterval(t); };
  }, [load, everyMs]);

  const mine = state.path === path;
  return { data: mine ? state.data : null, error: mine ? state.error : null, loading: !mine || !state.done, reload: load };
}
