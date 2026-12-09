import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("other user profile actions (Kirim Pesan, Add Friend, Teman)", () => {
  it("supports friend relation lookup and unfriend server action", () => {
    const friendsQueries = readFileSync(resolve(process.cwd(), "src/modules/friends/queries.ts"), "utf8");
    const friendsActions = readFileSync(resolve(process.cwd(), "src/modules/friends/actions.ts"), "utf8");

    expect(friendsQueries).toContain("export async function getFriendRelationWith");
    expect(friendsActions).toContain("export async function removeFriendAction");
    expect(friendsActions).toContain('revalidatePath(`/profil/${targetUserId}`)');
  });

  it("renders X-style Kirim Pesan + Add Friend and Facebook-style Teman -> Hapus Pertemanan on other user profiles", () => {
    const publicProfilePage = readFileSync(resolve(process.cwd(), "src/app/(user)/profil/[id]/page.tsx"), "utf8");
    const profilePage = readFileSync(resolve(process.cwd(), "src/components/profile/profile-page.tsx"), "utf8");
    const profileActions = readFileSync(resolve(process.cwd(), "src/components/profile/profile-actions.tsx"), "utf8");
    const profileCss = readFileSync(resolve(process.cwd(), "src/components/profile/profile-page.module.css"), "utf8");

    expect(publicProfilePage).toContain("getFriendRelationWith(profile.id)");
    expect(publicProfilePage).toContain("friendStatus={friendStatus}");
    expect(profilePage).toContain("<ProfileActions");
    expect(profileActions).toContain("Kirim Pesan");
    expect(profileActions).toContain("Add Friend");
    expect(profileActions).toContain("Teman");
    expect(profileActions).toContain("Hapus Pertemanan");
    expect(profileActions).toContain("removeFriendAction");
    expect(profileCss).toContain(".actionRow");
    expect(profileCss).toContain(".friendsMenu");
    expect(profileCss).not.toMatch(/\.profileCard\s*\{[^}]*overflow:\s*hidden/);
  });
});
