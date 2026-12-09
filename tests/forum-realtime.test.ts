import { describe, expect, it } from "vitest";
import { applyForumEventToFeed, applyForumEventToPost, selectTopLikedComments } from "@/lib/forum/feed-state";
import type { FeedComment, FeedPost } from "@/modules/forum/types";

function makeComment(overrides: Partial<FeedComment> = {}): FeedComment {
  return {
    id: "10",
    parentId: null,
    authorId: 2,
    authorName: "Budi",
    timeAgo: "baru saja",
    text: "Halo",
    isEdited: false,
    likes: 0,
    mentions: [],
    replies: [],
    ...overrides,
  };
}

function makePost(overrides: Partial<FeedPost> = {}): FeedPost {
  return {
    id: "1",
    authorId: 1,
    authorName: "Andi",
    authorMajor: "Informatika",
    timeAgo: "baru saja",
    text: "Post awal #kampus",
    isEdited: false,
    hashtags: ["#kampus"],
    mentions: [],
    hasImage: false,
    likes: 0,
    likedByViewer: false,
    commentCount: 0,
    comments: [],
    ...overrides,
  };
}

describe("forum realtime feed state", () => {
  it("menambahkan postingan baru tanpa duplikasi", () => {
    const existing = makePost({ id: "1" });
    const created = makePost({ id: "2", text: "Post baru" });

    const next = applyForumEventToFeed([existing], { type: "post:created", post: created }, 99);
    expect(next.map((p) => p.id)).toEqual(["2", "1"]);

    const deduped = applyForumEventToFeed(next, { type: "post:created", post: created }, 99);
    expect(deduped).toHaveLength(2);
  });

  it("memperbarui teks dan menghapus postingan secara realtime", () => {
    const post = makePost({ id: "1" });
    const updated = applyForumEventToFeed(
      [post],
      { type: "post:updated", postId: "1", text: "Diubah #baru", hashtags: ["#baru"], isEdited: true },
    );
    expect(updated[0].text).toBe("Diubah #baru");
    expect(updated[0].hashtags).toEqual(["#baru"]);
    expect(updated[0].isEdited).toBe(true);

    const afterDelete = applyForumEventToFeed(updated, { type: "post:deleted", postId: "1" });
    expect(afterDelete).toHaveLength(0);
  });

  it("memperbarui jumlah like dan status liked hanya untuk actor terkait", () => {
    const post = makePost({ id: "1", likes: 2, likedByViewer: false });

    const otherUserLiked = applyForumEventToPost(
      post,
      { type: "post:liked", postId: "1", count: 3, actorId: 5, liked: true },
      9,
    );
    expect(otherUserLiked?.likes).toBe(3);
    expect(otherUserLiked?.likedByViewer).toBe(false);

    const selfLiked = applyForumEventToPost(
      post,
      { type: "post:liked", postId: "1", count: 3, actorId: 9, liked: true },
      9,
    );
    expect(selfLiked?.likes).toBe(3);
    expect(selfLiked?.likedByViewer).toBe(true);
  });

  it("menambah, mengedit, dan menghapus komentar serta balasan secara realtime", () => {
    const post = makePost({ id: "1" });
    const rootComment = makeComment({ id: "10", text: "Komentar 1" });
    const replyComment = makeComment({ id: "11", parentId: "10", text: "Balasan 1" });

    let next = applyForumEventToPost(post, {
      type: "comment:created",
      postId: "1",
      count: 1,
      comment: rootComment,
    })!;
    expect(next.commentCount).toBe(1);
    expect(next.comments).toHaveLength(1);

    // Duplikasi event yang sama tidak menggandakan komentar
    next = applyForumEventToPost(next, {
      type: "comment:created",
      postId: "1",
      count: 1,
      comment: rootComment,
    })!;
    expect(next.comments).toHaveLength(1);

    // Tambah balasan bersarang
    next = applyForumEventToPost(next, {
      type: "comment:created",
      postId: "1",
      count: 2,
      comment: replyComment,
    })!;
    expect(next.commentCount).toBe(2);
    expect(next.comments[0].replies).toHaveLength(1);

    // Edit balasan
    next = applyForumEventToPost(next, {
      type: "comment:updated",
      postId: "1",
      commentId: "11",
      text: "Balasan diedit",
      isEdited: true,
    })!;
    expect(next.comments[0].replies[0].text).toBe("Balasan diedit");
    expect(next.comments[0].replies[0].isEdited).toBe(true);

    // Hapus komentar induk
    next = applyForumEventToPost(next, {
      type: "comment:deleted",
      postId: "1",
      commentId: "10",
      count: 0,
    })!;
    expect(next.commentCount).toBe(0);
    expect(next.comments).toHaveLength(0);
  });

  it("memperbarui jumlah like komentar dan status liked secara realtime", () => {
    const reply = makeComment({ id: "11", parentId: "10", likes: 1, likedByViewer: false });
    const root = makeComment({ id: "10", likes: 0, likedByViewer: false, replies: [reply] });
    const post = makePost({ id: "1", commentCount: 2, comments: [root] });

    const byOther = applyForumEventToPost(
      post,
      { type: "comment:liked", postId: "1", commentId: "11", count: 2, actorId: 8, liked: true },
      9,
    )!;
    expect(byOther.comments[0].replies[0].likes).toBe(2);
    expect(byOther.comments[0].replies[0].likedByViewer).toBe(false);

    const bySelf = applyForumEventToPost(
      byOther,
      { type: "comment:liked", postId: "1", commentId: "10", count: 1, actorId: 9, liked: true },
      9,
    )!;
    expect(bySelf.comments[0].likes).toBe(1);
    expect(bySelf.comments[0].likedByViewer).toBe(true);
  });

  it("memilih maksimal 2 komentar dengan like terbanyak untuk pratinjau beranda", () => {
    const c1 = makeComment({ id: "1", likes: 2 });
    const c2 = makeComment({ id: "2", likes: 15 });
    const c3 = makeComment({ id: "3", likes: 7 });
    const c4 = makeComment({ id: "4", likes: 0 });

    const preview = selectTopLikedComments([c1, c2, c3, c4], 2);
    expect(preview.map((c) => c.id)).toEqual(["2", "3"]);

    const previewWithPinned = selectTopLikedComments([c1, c2, c3, c4], 2, new Set(["4"]));
    expect(previewWithPinned.map((c) => c.id)).toEqual(["2", "3", "4"]);
  });

  it("memperbarui jumlah suara polling dan daftar peserta tanpa membocorkan pilihan peserta", () => {
    const post = makePost({
      id: "1",
      poll: {
        id: "50",
        question: "Pilih jadwal",
        options: [
          { id: "100", text: "Pagi", votes: 1 },
          { id: "101", text: "Sore", votes: 0 },
        ],
        viewerOptionId: "100",
        voters: [{ id: 1, name: "Andi", photo: null }],
      },
    });

    const next = applyForumEventToPost(post, {
      type: "poll:voted",
      postId: "1",
      pollId: "50",
      counts: [
        { optionId: "100", votes: 1 },
        { optionId: "101", votes: 1 },
      ],
      voters: [
        { id: 2, name: "Budi", photo: null },
        { id: 1, name: "Andi", photo: null },
      ],
    })!;

    expect(next.poll?.options).toEqual([
      { id: "100", text: "Pagi", votes: 1 },
      { id: "101", text: "Sore", votes: 1 },
    ]);
    expect(next.poll?.viewerOptionId).toBe("100");
    expect(next.poll?.voters).toEqual([
      { id: 2, name: "Budi", photo: null },
      { id: 1, name: "Andi", photo: null },
    ]);
  });
});
