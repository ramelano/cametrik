import { useEffect, useRef, useState } from "react";
import { IDLE_WARNING_MS, idleState, idleStorage, idleStorageKey, readIdleActivity, writeIdleActivity, type IdleRole } from "./idle-session";

export type IdleEndReason = "expired" | "session-changed";

/** Uses wall-clock deadlines so sleep, background timer throttling and reload cannot restart an idle session. */
export function useIdleSession(role: IdleRole | null, identity: string, isCurrent: () => boolean, onEnd: (reason: IdleEndReason) => void) {
  const [warningSeconds, setWarningSeconds] = useState<number | null>(null);
  const latest = useRef({ isCurrent, onEnd });
  latest.current = { isCurrent, onEnd };
  const resumeRef = useRef(() => {});
  const logoutRef = useRef(() => {});
  useEffect(() => {
    setWarningSeconds(null);
    if (!role || !identity) return;
    const storage = idleStorage(role);
    let last = readIdleActivity(storage, role, identity, Date.now()) ?? Date.now();
    let ended = false;
    let timer: number | undefined;
    let lastWrite = last;
    let warning = false;
    // Persist an initial deadline for existing sessions when the feature is first deployed.
    writeIdleActivity(storage, role, identity, last);
    const sync = () => {
      const now = Date.now();
      const stored = readIdleActivity(storage, role, identity, now);
      if (stored !== null) last = Math.max(last, stored);
      // A backward clock adjustment cannot give an unbounded session.
      last = Math.min(last, now);
      return now;
    };
    const finish = (reason: IdleEndReason) => {
      if (ended) return;
      ended = true;
      window.clearTimeout(timer);
      setWarningSeconds(null);
      latest.current.onEnd(reason);
    };
    const check = () => {
      if (ended) return false;
      window.clearTimeout(timer);
      if (!latest.current.isCurrent()) { finish("session-changed"); return false; }
      const now = sync();
      const state = idleState(role, last, now);
      if (state.status === "expired") { finish("expired"); return false; }
      warning = state.status === "warning";
      setWarningSeconds(warning ? Math.ceil(state.remainingMs / 1000) : null);
      timer = window.setTimeout(check, Math.max(1, warning ? Math.min(1000, state.remainingMs) : state.remainingMs - IDLE_WARNING_MS));
      return true;
    };
    const activity = (explicit = false) => {
      // Check elapsed time before accepting a new interaction, including after phone sleep.
      if (!check()) return false;
      if (warning && !explicit) return true;
      last = Date.now();
      if (explicit || last - lastWrite >= 1000 || lastWrite > last) {
        writeIdleActivity(storage, role, identity, last);
        lastWrite = last;
      }
      return check();
    };
    const onActivity = (event: Event) => {
      if (!event.isTrusted || document.visibilityState === "hidden") return;
      if (event.type === "pointermove" && Date.now() - last < 1000) return;
      if (!activity()) { event.stopImmediatePropagation(); if (event.cancelable) event.preventDefault(); }
    };
    const onVisibility = () => {
      // Merely switching back to a tab is not activity. Retain the real last event.
      if (!ended && document.visibilityState === "hidden" && latest.current.isCurrent()) {
        sync();
        writeIdleActivity(storage, role, identity, last);
      }
      check();
    };
    const onStorage = (event: StorageEvent) => {
      if (role === "member" && (event.key === idleStorageKey(role) || event.key === "marhlab.session.v1" || event.key === null)) check();
    };
    const events = ["pointerdown", "pointermove", "keydown", "input", "touchstart", "wheel"];
    events.forEach(event => document.addEventListener(event, onActivity, { capture: true, passive: false }));
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    window.addEventListener("storage", onStorage);
    resumeRef.current = () => activity(true);
    logoutRef.current = () => finish(latest.current.isCurrent() ? "expired" : "session-changed");
    check();
    return () => {
      ended = true;
      window.clearTimeout(timer);
      events.forEach(event => document.removeEventListener(event, onActivity, true));
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("storage", onStorage);
      resumeRef.current = () => {};
      logoutRef.current = () => {};
    };
  }, [role, identity]);
  return { warningSeconds, resume: () => resumeRef.current(), signOut: () => logoutRef.current() };
}
