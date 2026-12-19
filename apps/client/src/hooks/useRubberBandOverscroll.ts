import { useEffect, useRef, useState, type CSSProperties } from "react";

/**
 * Adds iOS-style rubber-band overscroll resistance when scrolling or dragging
 * past the start/end edge of a scrollable container.
 */
export function useRubberBandOverscroll<T extends HTMLElement = HTMLDivElement>(
  axis: "x" | "y" = "y",
  maxPull = 28
) {
  const containerRef = useRef<T | null>(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;

    let wheelAccum = 0;
    let wheelTimer: number | null = null;
    let touchStartCoord: number | null = null;

    const damp = (delta: number) => {
      const sign = delta < 0 ? -1 : 1;
      const abs = Math.abs(delta);
      return sign * maxPull * (1 - Math.exp(-abs / 90));
    };

    const atStart = () => (axis === "y" ? el.scrollTop <= 1 : el.scrollLeft <= 1);
    const atEnd = () =>
      axis === "y"
        ? el.scrollTop + el.clientHeight >= el.scrollHeight - 1
        : el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;

    const onWheel = (e: WheelEvent) => {
      const delta = axis === "y" ? e.deltaY : Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0;
      if (delta === 0) return;

      if ((delta < 0 && atStart()) || (delta > 0 && atEnd())) {
        wheelAccum = Math.max(-220, Math.min(220, wheelAccum - delta * 0.45));
        setDragging(false);
        setOffset(damp(wheelAccum));
        if (wheelTimer !== null) window.clearTimeout(wheelTimer);
        wheelTimer = window.setTimeout(() => {
          wheelAccum = 0;
          setOffset(0);
        }, 140);
      } else if (wheelAccum !== 0) {
        wheelAccum = 0;
        setOffset(0);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      touchStartCoord = axis === "y" ? t.clientY : t.clientX;
      setDragging(true);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (touchStartCoord === null) return;
      const t = e.touches[0];
      if (!t) return;
      const current = axis === "y" ? t.clientY : t.clientX;
      const delta = current - touchStartCoord;
      if ((delta > 0 && atStart()) || (delta < 0 && atEnd())) {
        setOffset(damp(delta * 0.6));
      } else {
        touchStartCoord = current;
        setOffset(0);
      }
    };

    const onTouchEnd = () => {
      touchStartCoord = null;
      setDragging(false);
      setOffset(0);
    };

    el.addEventListener("wheel", onWheel, { passive: true });
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      if (wheelTimer !== null) window.clearTimeout(wheelTimer);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [axis, maxPull]);

  const contentStyle: CSSProperties = {
    transform:
      offset === 0
        ? undefined
        : axis === "y"
          ? `translate3d(0, ${offset.toFixed(1)}px, 0)`
          : `translate3d(${offset.toFixed(1)}px, 0, 0)`,
    transition: dragging ? "none" : "transform 340ms cubic-bezier(0.22, 1, 0.36, 1)",
    willChange: offset !== 0 ? "transform" : undefined,
  };

  return { containerRef, contentStyle };
}
