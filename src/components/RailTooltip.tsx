import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

type Tooltip = { text: string; left: number; top: number };

/** Visual duplicate of the control's accessible name, outside the scrollable rail.
 * Opens on hover or keyboard focus, is hoverable and dismissible by Escape. */
export default function RailTooltip({ railRef, enabled }: { railRef: RefObject<HTMLElement | null>; enabled: boolean }) {
  const [tip, setTip] = useState<Tooltip | null>(null);
  const current = useRef<HTMLElement | null>(null);
  const showTimer = useRef<number | undefined>(undefined);
  const hideTimer = useRef<number | undefined>(undefined);
  const hoverTip = useRef(false);
  const hovered = useRef<HTMLElement | null>(null);
  const cancelTimers = () => { window.clearTimeout(showTimer.current); window.clearTimeout(hideTimer.current); };
  const hide = () => { cancelTimers(); current.current = null; setTip(null); };
  const focused = () => current.current === document.activeElement && Boolean(current.current?.matches(":focus-visible"));
  const laterHide = () => {
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => { if (!hoverTip.current && !focused() && hovered.current !== current.current) hide(); }, 160);
  };
  useEffect(() => {
    hide(); hovered.current = null; hoverTip.current = false;
    if (!enabled || !railRef.current) return;
    const rail = railRef.current;
    const find = (node: EventTarget | null) => {
      const el = node instanceof Element ? node.closest<HTMLElement>("[data-rail-tooltip]") : null;
      return el && rail.contains(el) ? el : null;
    };
    const show = (element: HTMLElement, delay: number) => {
      cancelTimers();
      if (current.current !== element) setTip(null);
      current.current = element;
      showTimer.current = window.setTimeout(() => {
        if (!element.isConnected || current.current !== element) return;
        const rect = element.getBoundingClientRect();
        const text = element.dataset.railTooltip || "";
        if (!text || rect.width === 0) return;
        setTip({ text, left: rect.right + 8, top: Math.max(28, Math.min(window.innerHeight - 28, rect.top + rect.height / 2)) });
      }, delay);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const item = find(e.target);
      if (!item || find(e.relatedTarget) === item) return;
      hovered.current = item; show(item, 150);
    };
    const out = (e: PointerEvent) => {
      const item = find(e.target);
      if (!item || find(e.relatedTarget) === item) return;
      hovered.current = null; window.clearTimeout(showTimer.current); laterHide();
    };
    const focusIn = (e: FocusEvent) => {
      const item = find(e.target);
      if (item && item.matches(":focus-visible")) show(item, 0);
    };
    const focusOut = () => laterHide();
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape" && current.current) { e.preventDefault(); hide(); } };
    const dismiss = () => { hovered.current = null; hide(); };
    rail.addEventListener("pointerover", over); rail.addEventListener("pointerout", out);
    rail.addEventListener("focusin", focusIn); rail.addEventListener("focusout", focusOut);
    rail.addEventListener("click", dismiss); rail.addEventListener("scroll", dismiss, true);
    document.addEventListener("keydown", escape); window.addEventListener("resize", dismiss); window.addEventListener("scroll", dismiss);
    return () => {
      cancelTimers(); current.current = null; hovered.current = null;
      rail.removeEventListener("pointerover", over); rail.removeEventListener("pointerout", out);
      rail.removeEventListener("focusin", focusIn); rail.removeEventListener("focusout", focusOut);
      rail.removeEventListener("click", dismiss); rail.removeEventListener("scroll", dismiss, true);
      document.removeEventListener("keydown", escape); window.removeEventListener("resize", dismiss); window.removeEventListener("scroll", dismiss);
    };
  }, [enabled, railRef]);
  if (!enabled || !tip) return null;
  return createPortal(<div className="ml-rail-tooltip" data-rail-tooltip-popup="" style={{ left: tip.left, top: tip.top }} aria-hidden="true"
    onPointerEnter={() => { hoverTip.current = true; window.clearTimeout(hideTimer.current); }}
    onPointerLeave={() => { hoverTip.current = false; laterHide(); }}>{tip.text}</div>, document.body);
}
