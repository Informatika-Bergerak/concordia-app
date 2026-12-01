"use client";

import { useEffect, useRef } from "react";

export type StickyCalculationParams = {
  currentTop: number;
  delta: number;
  elHeight: number;
  viewportHeight: number;
  topOffset: number;
  bottomOffset?: number;
  scrollY: number;
};

/**
 * Pure calculation for X/Twitter style sticky scrolling.
 * - Initial state / fits in viewport: stays pinned at topOffset (no scroll).
 * - Taller than viewport: scrolls until bottom edge is reached, then sticks.
 * - Scrolling up: scrolls down until top edge is reached, then sticks.
 */
export function calculateXStickyTop({
  currentTop,
  delta,
  elHeight,
  viewportHeight,
  topOffset,
  bottomOffset = 16,
  scrollY,
}: StickyCalculationParams): number {
  // ponytail: X-style bidirectional sticky sidebar calculation; upgrade to track virtualization if sidebar exceeds 10k items
  if (elHeight + topOffset + bottomOffset <= viewportHeight) {
    return topOffset;
  }

  if (scrollY <= 0) {
    return topOffset;
  }

  const maxTop = topOffset;
  const minTop = viewportHeight - elHeight - bottomOffset;

  return Math.min(maxTop, Math.max(minTop, currentTop - delta));
}

export function resolveStickyTopOffset(
  computedTop: string,
  stickyTopVar: string,
  hasHeader: boolean,
  fallback = 16,
): number {
  const topPx = parseFloat(computedTop);
  if (!Number.isNaN(topPx)) return topPx;
  const varPx = parseFloat(stickyTopVar);
  if (!Number.isNaN(varPx)) return varPx;
  return hasHeader ? 66 : fallback;
}

export function useXStickyNav(
  ref: React.RefObject<HTMLElement | null>,
  stageRef: React.RefObject<HTMLElement | null>,
  bottomOffset = 16,
  resetKey?: unknown,
) {
  const currentTopRef = useRef<number | null>(null);
  const lastScrollYRef = useRef<number>(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    let cachedTopOffset: number | null = null;
    let lastHasHeader: boolean | null = null;

    function getTopOffset(target: HTMLElement): number {
      const stage = stageRef.current || target.closest("[class*='stage']") || target.parentElement;
      const hasHeader = stage?.firstElementChild?.tagName === "HEADER";
      if (cachedTopOffset !== null && lastHasHeader === hasHeader) {
        return cachedTopOffset;
      }

      const prevTop = target.style.top;
      if (prevTop) target.style.top = "";
      const computedTop = window.getComputedStyle(target).top;
      if (prevTop) target.style.top = prevTop;

      const stickyVar = stage
        ? window.getComputedStyle(stage).getPropertyValue("--sticky-top")
        : "";
      cachedTopOffset = resolveStickyTopOffset(computedTop, stickyVar, Boolean(hasHeader));
      lastHasHeader = Boolean(hasHeader);
      return cachedTopOffset;
    }

    function update() {
      if (!el || el.offsetParent === null) {
        if (el) el.style.top = "";
        currentTopRef.current = null;
        lastScrollYRef.current = window.scrollY;
        return;
      }

      const scrollY = window.scrollY;
      const delta = scrollY - lastScrollYRef.current;
      lastScrollYRef.current = scrollY;

      const topOffset = getTopOffset(el);
      const viewportHeight = window.innerHeight;
      const elHeight = el.offsetHeight;

      const currentTop = currentTopRef.current ?? topOffset;
      const nextTop = calculateXStickyTop({
        currentTop,
        delta,
        elHeight,
        viewportHeight,
        topOffset,
        bottomOffset,
        scrollY,
      });

      if (currentTopRef.current !== nextTop || el.style.top !== `${nextTop}px`) {
        currentTopRef.current = nextTop;
        el.style.top = `${nextTop}px`;
      }
    }

    function handleResize() {
      cachedTopOffset = null;
      update();
    }

    lastScrollYRef.current = window.scrollY;
    currentTopRef.current = null;
    update();

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);

    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", handleResize, { passive: true });

    return () => {
      ro?.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", handleResize);
      if (el) el.style.top = "";
    };
  }, [ref, stageRef, bottomOffset, resetKey]);
}
