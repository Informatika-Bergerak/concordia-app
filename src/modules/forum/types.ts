import type { Role, UserType } from "@/generated/prisma/enums";

export type FeedMention = {
  userId: number;
  name: string;
  username: string;
};

export type FeedComment = {
  id: string;
  parentId: string | null;
  authorId: number;
  authorName: string;
  authorPhoto?: string | null;
  authorRole?: Role;
  authorType?: UserType | null;
  authorTrustScore?: number;
  timeAgo: string;
  text: string;
  gifUrl?: string;
  isEdited: boolean;
  likes: number;
  likedByViewer?: boolean;
  mentions: FeedMention[];
  replies: FeedComment[];
};

export type PollVoter = {
  id: number;
  name: string;
  photo: string | null;
};

export type FeedPost = {
  id: string;
  authorId: number;
  authorName: string;
  authorPhoto?: string | null;
  authorRole?: Role;
  authorType?: UserType | null;
  authorTrustScore?: number;
  authorMajor: string;
  timeAgo: string;
  text: string;
  gifUrl?: string;
  isEdited: boolean;
  hashtags: string[];
  mentions: FeedMention[];
  location?: { label: string; url?: string; latitude?: number; longitude?: number };
  event?: { title: string; date: string; time: string; location: string; url?: string };
  poll?: { id: string; question: string; options: { id: string; text: string; votes: number }[]; viewerOptionId?: string; voters?: PollVoter[] };
  hasImage: boolean;
  imageUrl?: string;
  videoUrl?: string;
  audioUrl?: string;
  likes: number;
  likedByViewer?: boolean;
  commentCount: number;
  comments: FeedComment[];
};
