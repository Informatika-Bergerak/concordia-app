import type { FeedComment, FeedPost, PollVoter } from "@/modules/forum/types";

export type ForumRealtimeEvent =
  | { type: "connected" }
  | { type: "post:created"; post: FeedPost }
  | { type: "post:updated"; postId: string; text: string; hashtags: string[]; isEdited: boolean }
  | { type: "post:deleted"; postId: string }
  | { type: "post:liked"; postId: string; count: number; actorId: number; liked: boolean }
  | { type: "poll:voted"; postId: string; pollId: string; counts: { optionId: string; votes: number }[]; voters: PollVoter[] }
  | { type: "comment:created"; postId: string; count: number; comment: FeedComment }
  | { type: "comment:updated"; postId: string; commentId: string; text: string; isEdited: boolean }
  | { type: "comment:deleted"; postId: string; commentId: string; count: number }
  | { type: "comment:liked"; postId: string; commentId: string; count: number; actorId: number; liked: boolean };
