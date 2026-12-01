import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("Security upgrade and UI polish validation", () => {
  it("Left Navigation sidebar retains transparent background (no white container background)", () => {
    const shellCss = readFileSync(
      resolve(process.cwd(), "src/components/mobile/mobile-shell.module.css"),
      "utf8",
    );
    // ponytail: verify .sidebar does not redeclare background: var(--surface)
    const sidebarRuleMatch = shellCss.match(/\.sidebar\s*\{[^}]+\}/);
    expect(sidebarRuleMatch).toBeTruthy();
    expect(sidebarRuleMatch![0]).not.toContain("background: var(--surface)");
  });

  it("TopBar profile link is hidden on tablet and desktop (>=768px) and matches main layout", () => {
    const topBarCss = readFileSync(
      resolve(process.cwd(), "src/components/mobile/top-bar.module.css"),
      "utf8",
    );
    expect(topBarCss).toContain(".profileLink");
    expect(topBarCss).toMatch(/@media\s*\(min-width:\s*768px\)\s*\{\s*\.profileLink\s*\{\s*display:\s*none;\s*\}\s*\}/);
    expect(topBarCss).toMatch(/@media\s*\(min-width:\s*768px\)\s*\{\s*\.notificationBtn\s*\{\s*display:\s*none;\s*\}\s*\}/);
    expect(topBarCss.indexOf(".notificationBtn")).toBeGreaterThan(topBarCss.indexOf(".round {"));
    expect(topBarCss).toContain("padding-left: 14px;");
    expect(topBarCss).toContain("width: clamp(180px, 20vw, 300px);");
    expect(topBarCss).toContain("grid-template-columns: var(--sidebar-width) minmax(0, 1fr) auto;");
    expect(topBarCss).toContain("grid-template-columns: var(--sidebar-width) minmax(0, 1fr) var(--right-sidebar-width);");

    const shellCss = readFileSync(
      resolve(process.cwd(), "src/components/mobile/mobile-shell.module.css"),
      "utf8",
    );
    expect(shellCss).toContain("right: max(24px, calc((100% - var(--shell-max)) / 2));");
  });

  it("desktop layout uses single page scrolling with sticky sidebars and no column overflow-y", () => {
    const shellCss = readFileSync(
      resolve(process.cwd(), "src/components/mobile/mobile-shell.module.css"),
      "utf8",
    );
    // ponytail: enforce single document scrollbar on desktop layout
    expect(shellCss).not.toMatch(/@media\s*\(min-width:\s*1024px\)\s*\{[^}]*\.stage\s*\{[^}]*height:\s*100dvh/);
    expect(shellCss).not.toMatch(/@media\s*\(min-width:\s*1024px\)\s*\{[^}]*\.sidebar\s*\{[^}]*overflow-y/);
    expect(shellCss).not.toMatch(/@media\s*\(min-width:\s*1024px\)\s*\{[^}]*\.main\s*\{[^}]*overflow-y:\s*auto/);
    expect(shellCss).not.toMatch(/@media\s*\(min-width:\s*1280px\)\s*\{[^}]*\.rightSidebar\s*\{[^}]*overflow-y/);
    expect(shellCss).toContain("position: sticky;");
    expect(shellCss).toContain("top: var(--sticky-top);");
  });

  it("X-style sticky: initial view (fits in viewport) does not scroll when main feed scrolls", async () => {
    const { calculateXStickyTop } = await import("@/components/mobile/x-sticky-sidebar");

    // Sidebar fits within viewport (e.g. before "Lihat Selengkapnya" is clicked)
    const params = {
      currentTop: 66,
      delta: 150,
      elHeight: 520,
      viewportHeight: 800,
      topOffset: 66,
      bottomOffset: 16,
      scrollY: 150,
    };

    // Stays at topOffset (no scrolling needed on initial view)
    expect(calculateXStickyTop(params)).toBe(66);

    // Deep scroll in main feed: sidebar remains at topOffset
    expect(
      calculateXStickyTop({
        ...params,
        delta: 1000,
        scrollY: 3500,
      }),
    ).toBe(66);
  });

  it("X-style sticky: expands on 'Lihat Selengkapnya' and only scrolls to bottom edge of nav, then sticks", async () => {
    const { calculateXStickyTop } = await import("@/components/mobile/x-sticky-sidebar");

    const viewportHeight = 800;
    const topOffset = 66;
    const bottomOffset = 16;
    const expandedHeight = 1100; // Taller than viewport (800)
    const expectedMinTop = viewportHeight - expandedHeight - bottomOffset; // 800 - 1100 - 16 = -316

    // Initial position at top
    let top = 66;
    let scrollY = 0;

    // User scrolls down by 100px
    top = calculateXStickyTop({
      currentTop: top,
      delta: 100,
      elHeight: expandedHeight,
      viewportHeight,
      topOffset,
      bottomOffset,
      scrollY: 100,
    });
    expect(top).toBe(-34); // Scrolled up by 100px

    // User scrolls further down until the bottom of the nav is reached (delta 282)
    top = calculateXStickyTop({
      currentTop: top,
      delta: 282,
      elHeight: expandedHeight,
      viewportHeight,
      topOffset,
      bottomOffset,
      scrollY: 382,
    });
    expect(top).toBe(expectedMinTop); // -316px: bottom edge is exactly 16px from viewport bottom

    // Verify bottom of nav position: top (-316) + height (1100) = 784px (viewport 800 - 16)
    expect(top + expandedHeight).toBe(viewportHeight - bottomOffset);

    // User continues scrolling down through a very long main feed (scrollY = 3000, 5000)
    top = calculateXStickyTop({
      currentTop: top,
      delta: 2000,
      elHeight: expandedHeight,
      viewportHeight,
      topOffset,
      bottomOffset,
      scrollY: 3000,
    });
    // Sidebar STICKS at bottom of nav, does NOT continue scrolling away
    expect(top).toBe(expectedMinTop);

    // User scrolls back up: top content becomes reachable again
    top = calculateXStickyTop({
      currentTop: top,
      delta: -150,
      elHeight: expandedHeight,
      viewportHeight,
      topOffset,
      bottomOffset,
      scrollY: 2850,
    });
    expect(top).toBe(expectedMinTop + 150);

    // User scrolls all the way back to the top (scrollY = 0)
    top = calculateXStickyTop({
      currentTop: top,
      delta: -500,
      elHeight: expandedHeight,
      viewportHeight,
      topOffset,
      bottomOffset,
      scrollY: 0,
    });
    expect(top).toBe(topOffset); // Fully back at top
  });

  it("resolveStickyTopOffset handles resolved computed top and calc(--sticky-top) with header", async () => {
    const { resolveStickyTopOffset } = await import("@/components/mobile/x-sticky-sidebar");

    expect(resolveStickyTopOffset("66px", "calc(66px + env(safe-area-inset-top, 0px))", true)).toBe(66);
    expect(resolveStickyTopOffset("auto", "calc(66px + env(safe-area-inset-top, 0px))", true)).toBe(66);
    expect(resolveStickyTopOffset("auto", "16px", false)).toBe(16);
  });
});
