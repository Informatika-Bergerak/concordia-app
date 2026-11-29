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
    expect(topBarCss).toContain("width: clamp(180px, 20vw, 300px);");
    expect(topBarCss).toContain("grid-template-columns: minmax(220px, 1fr) minmax(360px, 680px) minmax(340px, 1fr);");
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
});
