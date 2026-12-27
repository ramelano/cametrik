import { useEffect, useState } from "react";

export type WorkspaceNavigation = "admin" | "member";
// Version 2 intentionally starts in the newly approved compact icon rail.
// The previous preference referred to a completely hidden sidebar.
export const desktopNavigationKey = (workspace: WorkspaceNavigation) => "marhlab.desktop-rail.v2." + workspace;

export function readDesktopNavigationExpanded(workspace: WorkspaceNavigation, storage: Pick<Storage, "getItem"> | null) {
  try { return storage?.getItem(desktopNavigationKey(workspace)) === "expanded"; }
  catch { return false; }
}

/** A desktop rail preference is separate from the mobile drawer's route/state. */
export function useDesktopNavigation(workspace: WorkspaceNavigation) {
  const [isDesktop, setIsDesktop] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 901px)").matches);
  const [expanded, setExpanded] = useState(() => {
    try { return readDesktopNavigationExpanded(workspace, window.localStorage); }
    catch { return false; }
  });
  useEffect(() => {
    const query = window.matchMedia("(min-width: 901px)");
    const update = () => setIsDesktop(query.matches);
    if (query.addEventListener) query.addEventListener("change", update);
    else query.addListener(update);
    return () => { if (query.removeEventListener) query.removeEventListener("change", update); else query.removeListener(update); };
  }, []);
  useEffect(() => {
    try { localStorage.setItem(desktopNavigationKey(workspace), expanded ? "expanded" : "compact"); }
    catch { /* remember only for the current mount if storage is unavailable */ }
  }, [workspace, expanded]);
  return { isDesktop, collapsed: isDesktop && !expanded, toggle: () => setExpanded(value => !value), expand: () => setExpanded(true) };
}
