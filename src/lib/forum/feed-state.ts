import type { FeedComment, FeedPost } from "@/modules/forum/types";
import type { ForumRealtimeEvent } from "@/lib/realtime/forum-types";

function hasComment(items: FeedComment[], commentId: string): boolean {
  for (const item of items) {
    if (item.id === commentId || hasComment(item.replies, commentId)) return true;
  }
  return false;
}

function insertComment(items: FeedComment[], comment: FeedComment): FeedComment[] {
  if (hasComment(items, comment.id)) return items;
  if (!comment.parentId) return [...items, comment];
  return items.map((item) =>
    item.id === comment.parentId
      ? { ...item, replies: [...item.replies, comment] }
      : { ...item, replies: insertComment(item.replies, comment) },
  );
}

function updateCommentInTree(
  items: FeedComment[],
  commentId: string,
  text: string,
  isEdited: boolean,
): FeedComment[] {
  return items.map((item) =>
    item.id === commentId
      ? { ...item, text, isEdited }
      : { ...item, replies: updateCommentInTree(item.replies, commentId, text, isEdited) },
  );
}

function updateCommentLikeInTree(
  items: FeedComment[],
  commentId: string,
  count: number,
  viewerId: number | undefined,
  actorId: number,
  liked: boolean,
): FeedComment[] {
  return items.map((item) =>
    item.id === commentId
      ? {
          ...item,
          likes: count,
          likedByViewer: viewerId !== undefined && actorId === viewerId ? liked : item.likedByViewer,
        }
      : {
          ...item,
          replies: updateCommentLikeInTree(item.replies, commentId, count, viewerId, actorId, liked),
        },
  );
}

function removeCommentFromTree(items: FeedComment[], commentId: string): FeedComment[] {
  const next: FeedComment[] = [];
  for (const item of items) {
    if (item.id === commentId) continue;
    next.push({
      ...item,
      replies: removeCommentFromTree(item.replies, commentId),
    });
  }
  return next;
}

/** Apply a realtime WebSocket event to a single FeedPost (returns null if deleted). */
export function applyForumEventToPost(
  post: FeedPost,
  event: ForumRealtimeEvent,
  viewerId?: number,
): FeedPost | null {
  switch (event.type) {
    case "post:deleted":
      return post.id === event.postId ? null : post;
    case "post:updated":
      if (post.id !== event.postId) return post;
      return {
        ...post,
        text: event.text,
        hashtags: event.hashtags,
        isEdited: event.isEdited,
      };
    case "post:liked":
      if (post.id !== event.postId) return post;
      return {
        ...post,
        likes: event.count,
        likedByViewer: viewerId !== undefined && event.actorId === viewerId ? event.liked : post.likedByViewer,
      };
    case "poll:voted":
      if (post.id !== event.postId || !post.poll || post.poll.id !== event.pollId) return post;
      return {
        ...post,
        poll: {
          ...post.poll,
          options: post.poll.options.map((option) => ({
            ...option,
            votes: event.counts.find((count) => count.optionId === option.id)?.votes ?? 0,
          })),
          voters: event.voters,
        },
      };
    case "comment:created":
      if (post.id !== event.postId) return post;
      return {
        ...post,
        commentCount: event.count,
        comments: insertComment(post.comments, event.comment),
      };
    case "comment:updated":
      if (post.id !== event.postId) return post;
      return {
        ...post,
        comments: updateCommentInTree(post.comments, event.commentId, event.text, event.isEdited),
      };
    case "comment:deleted":
      if (post.id !== event.postId) return post;
      return {
        ...post,
        commentCount: event.count,
        comments: removeCommentFromTree(post.comments, event.commentId),
      };
    case "comment:liked":
      if (post.id !== event.postId) return post;
      return {
        ...post,
        comments: updateCommentLikeInTree(
          post.comments,
          event.commentId,
          event.count,
          viewerId,
          event.actorId,
          event.liked,
        ),
      };
    default:
      return post;
  }
}

/** Apply a realtime WebSocket event to an array of FeedPost items. */
export function applyForumEventToFeed(
  posts: FeedPost[],
  event: ForumRealtimeEvent,
  viewerId?: number,
): FeedPost[] {
  if (event.type === "post:created") {
    if (posts.some((post) => post.id === event.post.id)) return posts;
    return [
      {
        ...event.post,
        likedByViewer: viewerId !== undefined && event.post.authorId === viewerId ? false : event.post.likedByViewer,
      },
      ...posts,
    ];
  }

  if (event.type === "post:deleted") {
    return posts.filter((post) => post.id !== event.postId);
  }

  return posts.map((post) => applyForumEventToPost(post, event, viewerId) ?? post);
}

/** Pick top-liked root comments for feed preview while keeping pinned (just-created) comments visible. */
export function selectTopLikedComments(
  comments: FeedComment[],
  limit?: number,
  pinnedIds?: Set<string>,
): FeedComment[] {
  if (!limit || limit <= 0) return comments;

  const sorted = [...comments].sort((a, b) => b.likes - a.likes);
  if (sorted.length <= limit) return sorted;

  const top = sorted.slice(0, limit);
  if (!pinnedIds?.size) return top;

  const included = new Set(top.map((item) => item.id));
  const extras = comments.filter((item) => pinnedIds.has(item.id) && !included.has(item.id));
  return [...top, ...extras];
}
