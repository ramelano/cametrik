import { useEffect, useState } from "react";

export type WorkspaceNavigation = "admin" | "member";
export const desktopNavigationKey = (workspace: WorkspaceNavigation) => "marhlab.desktop-nav.v1." + workspace;

export function readDesktopNavigationHidden(workspace: WorkspaceNavigation, storage: Pick<Storage, "getItem"> | null) {
  try { return storage?.getItem(desktopNavigationKey(workspace)) === "hidden"; }
  catch { return false; }
}

/** A desktop preference is separate from the mobile drawer's current route/state. */
export function useDesktopNavigation(workspace: WorkspaceNavigation) {
  const [isDesktop, setIsDesktop] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 901px)").matches);
  const [hidden, setHidden] = useState(() => {
    try { return readDesktopNavigationHidden(workspace, window.localStorage); }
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
    try { localStorage.setItem(desktopNavigationKey(workspace), hidden ? "hidden" : "open"); }
    catch { /* remember only for the current mount if storage is unavailable */ }
  }, [workspace, hidden]);
  return { isDesktop, hidden: isDesktop && hidden, toggle: () => setHidden(value => !value) };
}
