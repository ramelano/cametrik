import { useEffect, useRef, useState } from "react";

export type WorkspaceNavigation = "admin" | "member";
export type RailPhase = "idle" | "opening" | "closing" | "settling";
export const desktopNavigationKey = (workspace: WorkspaceNavigation) => "marhlab.desktop-rail.v2." + workspace;
export const RAIL_WIDTH_MS = 250;
export const RAIL_LABEL_EXIT_MS = 90;

export function readDesktopNavigationExpanded(workspace: WorkspaceNavigation, storage: Pick<Storage, "getItem"> | null) {
  try { return storage?.getItem(desktopNavigationKey(workspace)) === "expanded"; }
  catch { return false; }
}

/** A desktop rail preference is separate from mobile drawer state. */
export function useDesktopNavigation(workspace: WorkspaceNavigation) {
  const [isDesktop, setIsDesktop] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 901px)").matches);
  const [expanded, setExpanded] = useState(() => {
    try { return readDesktopNavigationExpanded(workspace, window.localStorage); }
    catch { return false; }
  });
  const [phase, setPhase] = useState<RailPhase>("idle");
  const target = useRef(expanded);
  const timer = useRef<number | undefined>(undefined);
  const cancel = () => window.clearTimeout(timer.current);
  const settle = (next: boolean) => { cancel(); setExpanded(next); setPhase("idle"); };
  useEffect(() => {
    const query = window.matchMedia("(min-width: 901px)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => { setIsDesktop(query.matches); if (!query.matches) settle(target.current); };
    const updateMotion = () => { if (reduced.matches) settle(target.current); };
    if (query.addEventListener) { query.addEventListener("change", update); reduced.addEventListener("change", updateMotion); }
    else { query.addListener(update); reduced.addListener(updateMotion); }
    return () => {
      cancel();
      if (query.removeEventListener) { query.removeEventListener("change", update); reduced.removeEventListener("change", updateMotion); }
      else { query.removeListener(update); reduced.removeListener(updateMotion); }
    };
  }, []);
  const change = (next: boolean) => {
    if (target.current === next) return;
    target.current = next;
    cancel();
    try { localStorage.setItem(desktopNavigationKey(workspace), next ? "expanded" : "compact"); }
    catch { /* this mount still works */ }
    if (!isDesktop || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { settle(next); return; }
    if (next) {
      setExpanded(true); setPhase("opening");
      timer.current = window.setTimeout(() => setPhase("idle"), RAIL_WIDTH_MS);
    } else {
      // Fade labels before making the rail narrow, preventing text clipping
      // and avoiding a flash during the width transition.
      setPhase("closing");
      timer.current = window.setTimeout(() => {
        setExpanded(false); setPhase("settling");
        timer.current = window.setTimeout(() => setPhase("idle"), RAIL_WIDTH_MS);
      }, RAIL_LABEL_EXIT_MS);
    }
  };
  return { isDesktop, collapsed: isDesktop && !expanded, phase: isDesktop ? phase : "idle", toggle: () => change(!target.current), expand: () => change(true) };
}
