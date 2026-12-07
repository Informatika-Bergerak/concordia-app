import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { getStaffSections } from "../src/components/menu/menu-config";

test("USER tidak memiliki menu staf", () => {
  expect(getStaffSections("USER")).toEqual([]);
});

test("MODERATOR hanya memiliki menu moderasi", () => {
  const sections = getStaffSections("MODERATOR");
  expect(sections).toHaveLength(1);
  expect(sections[0].title).toBe("Moderasi");
  expect(sections.flatMap((section) => section.links).map((link) => link.href)).not.toContain("/admin");
});

test("ADMIN memiliki seluruh tautan staf", () => {
  const links = getStaffSections("ADMIN").flatMap((section) => section.links).map((link) => link.href);
  expect(links).toEqual(expect.arrayContaining(["/moderator", "/admin", "/admin/laporan", "/admin/users", "/admin/audit-logs"]));
});

test("sidebar profile chevron acts as dropdown with Detail Profile, Ubah Kata Sandi, and Log Out and omits bottom logout button", () => {
  const source = readFileSync(resolve(process.cwd(), "src/components/menu/menu-content.tsx"), "utf8");
  expect(source).toContain('aria-haspopup="menu"');
  expect(source).toContain('role="menu"');
  expect(source).toContain("Detail Profile");
  expect(source).toContain("Ubah Kata Sandi");
  expect(source).toContain('href="/change-password"');
  expect(source).toContain("Log Out");
  expect(source).not.toContain("styles.logoutBtn");
});
