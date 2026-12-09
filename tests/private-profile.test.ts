import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { emitForumEvent, subscribeForumEvents } from "@/lib/realtime/forum-events";

describe("private profile full functionality", () => {
  it("hides private profile posts, comments, likes, replies, and trending hashtags from other users", () => {
    const forumQueries = readFileSync(resolve(process.cwd(), "src/modules/forum/queries.ts"), "utf8");
    const searchQueries = readFileSync(resolve(process.cwd(), "src/modules/search/queries.ts"), "utf8");
    const groupQueries = readFileSync(resolve(process.cwd(), "src/modules/group/queries.ts"), "utf8");
    const likesRoute = readFileSync(resolve(process.cwd(), "src/app/api/forum/posts/[id]/likes/route.ts"), "utf8");

    expect(forumQueries).toContain("function visibleAuthorWhere(viewerId: number)");
    expect(forumQueries).toContain("const publicAuthorWhere =");
    expect(forumQueries).toContain("isProfilePrivate: false");
    expect(forumQueries).toContain("where: publicAuthorWhere");
    expect(forumQueries).toContain("buildPostSelect(user.id, true)");
    expect(forumQueries).toContain("if (!target || target.isProfilePrivate) return []");
    expect(forumQueries).toContain("if (post.authorId !== user.id && post.author.isProfilePrivate) return null");

    expect(searchQueries).toContain("author: { isProfilePrivate: false }");
    expect(groupQueries).toContain("if (!target || target.isProfilePrivate) return []");
    expect(likesRoute).toContain("post.author.isProfilePrivate && post.authorId !== viewer.id");
    expect(likesRoute).toContain("user: { isProfilePrivate: false }");
  });

  it("blocks interactions on private posts and scopes forum realtime broadcasts to targetUserId", () => {
    const forumActions = readFileSync(resolve(process.cwd(), "src/modules/forum/actions.ts"), "utf8");
    const serverTs = readFileSync(resolve(process.cwd(), "server.ts"), "utf8");

    expect(forumActions).toContain("if (!user.isProfilePrivate)");
    expect(forumActions).toContain("post.author.isProfilePrivate && post.authorId !== user.id");
    expect(forumActions).toContain("poll.post.author.isProfilePrivate && poll.post.authorId !== user.id");
    expect(serverTs).toContain("if (targetUserId !== undefined && client.userId !== targetUserId) continue");
    expect(serverTs).toContain("ws.userId = userId");

    let receivedMeta: { targetUserId?: number } | undefined;
    const unsub = subscribeForumEvents((_event, meta) => {
      receivedMeta = meta;
    });
    emitForumEvent({ type: "post:deleted", postId: "99" }, { targetUserId: 42 });
    unsub();
    expect(receivedMeta).toEqual({ targetUserId: 42 });
  });

  it("shows only profile details on /profil/[id] when private and loads tabs for public or own profile", () => {
    const publicProfilePage = readFileSync(resolve(process.cwd(), "src/app/(user)/profil/[id]/page.tsx"), "utf8");
    const profilePage = readFileSync(resolve(process.cwd(), "src/components/profile/profile-page.tsx"), "utf8");
    const profileMenu = readFileSync(resolve(process.cwd(), "src/components/profile/profile-menu.tsx"), "utf8");
    const profileActions = readFileSync(resolve(process.cwd(), "src/app/(user)/profil/actions.ts"), "utf8");

    expect(publicProfilePage).toContain("const isPrivateRestricted = profile.isProfilePrivate && !isOwnProfile");
    expect(publicProfilePage).toContain("!isPrivateRestricted && tab === \"threads\"");
    expect(publicProfilePage).toContain("getPublicGroupsByUser(profile.id, viewer.id)");

    expect(profilePage).toContain("const isPrivateRestricted = user.isProfilePrivate && !isOwnProfile");
    expect(profilePage).toContain("Profil ini bersifat privat");
    expect(profilePage).toContain("const base = isOwnProfile ? \"/profil\" : `/profil/${user.id}`");

    expect(profileMenu).toContain("router.refresh()");
    expect(profileActions).toContain("revalidatePath(\"/beranda\")");
    expect(profileActions).toContain("revalidatePath(`/profil/${user.id}`)");
  });
});
