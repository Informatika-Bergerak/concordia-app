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

  it("mobile navigation keeps all five main tabs visible", () => {
    const topBarCss = readFileSync(
      resolve(process.cwd(), "src/components/mobile/top-bar.module.css"),
      "utf8",
    );
    expect(topBarCss).toMatch(/\.tabs\s*\{[^}]*grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/);
    expect(topBarCss).not.toContain("tabletOnlyTab");
  });

  it("admin shell grids mobile navigation and scrolls the tablet nav when needed", () => {
    const appCss = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");
    expect(appCss).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*?\.topbar\s*\{[^}]*flex-direction:\s*column/);
    expect(appCss).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*?\.nav\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(116px,\s*1fr\)\)/);
    expect(appCss).toMatch(/\.nav a\s*\{[^}]*white-space:\s*nowrap/);
    expect(appCss).toMatch(/@media\s*\(min-width:\s*641px\)\s*and\s*\(max-width:\s*1023px\)\s*\{[\s\S]*?\.nav\s*\{[^}]*flex:\s*0 0 100%[^}]*overflow-x:\s*auto/);
  });

  it("admin report filters have separated labels and wrap status chips cleanly on mobile", () => {
    const reportCss = readFileSync(
      resolve(process.cwd(), "src/components/report/report.module.css"),
      "utf8",
    );
    expect(reportCss).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*?\.adminToolbar\s*\{[^}]*align-items:\s*stretch/);
    expect(reportCss).toMatch(/\.toolbarLabel\s*\{[^}]*flex:\s*0 0 100%/);
    expect(reportCss).toMatch(/\.chip\s*\{[^}]*white-space:\s*nowrap/);
    expect(reportCss).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*?\.statGrid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
    expect(reportCss).toMatch(/@media\s*\(min-width:\s*641px\)\s*and\s*\(max-width:\s*1023px\)\s*\{[^}]*\.statGrid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
    expect(reportCss).not.toMatch(/\.statAlert\s*\{[^}]*grid-column:/);
    expect(reportCss).not.toMatch(/\.stat:nth-child\(3\):not\(\.statAlert\)/);
  });

  it("marketplace hide confirmation stays opaque outside the page color scope", () => {
    const sellerCss = readFileSync(
      resolve(process.cwd(), "src/components/marketplace/seller.module.css"),
      "utf8",
    );
    expect(sellerCss).toContain("background: var(--mp-surface, #fff);");
    expect(sellerCss).toContain("background: var(--mp-field, #d9d7dc);");
  });

  it("marketplace management buttons fit narrow listing cards", () => {
    const marketplaceCss = readFileSync(
      resolve(process.cwd(), "src/components/marketplace/marketplace.module.css"),
      "utf8",
    );
    expect(marketplaceCss).toMatch(/\.cardManage\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto/);
    expect(marketplaceCss).toMatch(/\.page \.cardManageBtn\s*\{[^}]*font-size:\s*0\.6875rem/);
    expect(marketplaceCss).not.toMatch(/@media\s*\(max-width:\s*767px\)\s*\{[^}]*\.cardManage\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*;/);
    expect(marketplaceCss).toMatch(/\.actions\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(marketplaceCss).toMatch(/\.actions \.primaryBtn\s*\{[^}]*flex:\s*1 1 110px/);
  });

  it("marketplace desktop pages use the available content width", () => {
    const marketplaceCss = readFileSync(
      resolve(process.cwd(), "src/components/marketplace/marketplace.module.css"),
      "utf8",
    );
    expect(marketplaceCss).not.toMatch(
      /@media\s*\(min-width:\s*960px\)\s*\{\s*\.page\s*\{[^}]*max-width:\s*680px/,
    );
  });

  it("admin listing status is controlled only inside the marketplace filter", () => {
    const marketplaceBrowser = readFileSync(
      resolve(process.cwd(), "src/components/marketplace/marketplace-browser.tsx"),
      "utf8",
    );
    expect(marketplaceBrowser).toContain("Status tawaran");
    expect(marketplaceBrowser).toContain('<option value="hidden">Disembunyikan</option>');
    expect(marketplaceBrowser).not.toContain("styles.chipRow");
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

  it("profile trust level keeps mobile stacked style on tablet and desktop", () => {
    const profileCss = readFileSync(
      resolve(process.cwd(), "src/components/profile/profile-page.module.css"),
      "utf8",
    );
    expect(profileCss).not.toContain('grid-template-areas:');
    expect(profileCss).not.toMatch(/@media\s*\(min-width:\s*768px\)[\s\S]*?\.trustSection\s*\{/);
  });

  it("profile detail fetches and displays bio with X-style layout", () => {
    const profileQueries = readFileSync(resolve(process.cwd(), "src/modules/profile/queries.ts"), "utf8");
    const ownProfilePage = readFileSync(resolve(process.cwd(), "src/app/(user)/profil/page.tsx"), "utf8");
    const profilePage = readFileSync(resolve(process.cwd(), "src/components/profile/profile-page.tsx"), "utf8");
    const profileCss = readFileSync(resolve(process.cwd(), "src/components/profile/profile-page.module.css"), "utf8");

    expect(profileQueries).toContain("bio: true");
    expect(ownProfilePage).toContain("bio: user.bio");
    expect(profilePage).toContain("styles.bio");
    expect(profileCss).toContain("white-space: pre-wrap");
  });

  it("edit profile uses X-style centered pop-up modal with preview toggle on tablet and desktop", () => {
    const editForm = readFileSync(resolve(process.cwd(), "src/components/profile/edit-profile-form.tsx"), "utf8");
    const editCss = readFileSync(resolve(process.cwd(), "src/components/profile/edit-profile.module.css"), "utf8");
    const profileMenu = readFileSync(resolve(process.cwd(), "src/components/profile/profile-menu.tsx"), "utf8");

    expect(editForm).toContain("aria-pressed={isPreview}");
    expect(editForm).toContain("Preview");
    expect(editForm).toContain("styles.previewPane");
    expect(editForm).not.toContain("Ubah Kata Sandi Anda");
    expect(editForm).not.toContain("Keluar dari akun");
    expect(editForm).toContain("(Opsional)");
    expect(editForm).toContain("styles.lockedInput");
    expect(editCss).toContain("cursor: not-allowed");
    expect(editCss).toMatch(/@media\s*\(min-width:\s*768px\)\s*\{[\s\S]*?\.backdrop\s*\{[\s\S]*?position:\s*fixed/);
    expect(profileMenu).toContain('mode="modal"');
  });

  it("profile cover image supports upload, removal, preview, persistence, and consistent 3:1 ratio", () => {
    const profilePage = readFileSync(resolve(process.cwd(), "src/components/profile/profile-page.tsx"), "utf8");
    const profileCss = readFileSync(resolve(process.cwd(), "src/components/profile/profile-page.module.css"), "utf8");
    const profileQueries = readFileSync(resolve(process.cwd(), "src/modules/profile/queries.ts"), "utf8");
    const editForm = readFileSync(resolve(process.cwd(), "src/components/profile/edit-profile-form.tsx"), "utf8");
    const editCss = readFileSync(resolve(process.cwd(), "src/components/profile/edit-profile.module.css"), "utf8");
    const updateAction = readFileSync(resolve(process.cwd(), "src/app/(user)/profil/ubah/actions.ts"), "utf8");

    expect(profileQueries).toContain("fotoSampul: true");
    expect(profilePage).toContain("user.fotoSampul");
    expect(profileCss).toContain("aspect-ratio: 3 / 1");
    expect(editCss).toContain("aspect-ratio: 3 / 1");
    expect(editForm).toContain('uploadFile(file, "covers")');
    expect(editForm).toContain("Hapus foto sampul");
    expect(editForm).toContain("coverPreview");
    expect(updateAction).toContain("fotoSampul");
  });

  it("profile displays full name below nickname in X-style handle slot when nickname is set", () => {
    const profilePage = readFileSync(resolve(process.cwd(), "src/components/profile/profile-page.tsx"), "utf8");
    const profileCss = readFileSync(resolve(process.cwd(), "src/components/profile/profile-page.module.css"), "utf8");
    const editForm = readFileSync(resolve(process.cwd(), "src/components/profile/edit-profile-form.tsx"), "utf8");
    const editCss = readFileSync(resolve(process.cwd(), "src/components/profile/edit-profile.module.css"), "utf8");

    expect(profilePage).toContain("showFullName");
    expect(profilePage).toContain("styles.fullNameHandle");
    expect(profileCss).toContain(".fullNameHandle");
    expect(editForm).toContain("showPreviewFullName");
    expect(editForm).toContain("styles.fullNameHandle");
    expect(editCss).toContain(".fullNameHandle");
  });

  it("profile threads render as standalone cards below header card without nested box stacking", () => {
    const profilePage = readFileSync(resolve(process.cwd(), "src/components/profile/profile-page.tsx"), "utf8");
    const profileCss = readFileSync(resolve(process.cwd(), "src/components/profile/profile-page.module.css"), "utf8");

    expect(profilePage).toContain("styles.profileMain");
    expect(profilePage).toContain("styles.tabContent");
    expect(profilePage).toContain("previewCommentLimit={2}");
    expect(profileCss).toContain(".profileMain");
    expect(profileCss).toContain(".tabCard");
    expect(profileCss).not.toContain("padding-bottom: 48px");
    expect(profileCss).not.toMatch(/\.postList\s*\{[^}]*background:\s*var\(--surface-muted\)/);
  });
});
