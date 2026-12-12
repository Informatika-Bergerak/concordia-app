export type GroupListItem = {
  id: number;
  name: string;
  description: string | null;
  photo: string | null;
  createdAt: Date;
  memberCount: number;
  lastMessage: {
    content: string;
    senderName: string;
    createdAt: Date;
  } | null;
};

export type GroupDetail = {
  id: number;
  name: string;
  description: string | null;
  photo: string | null;
  visibility: "PUBLIC" | "PRIVATE";
  creatorId: number;
  creatorName: string;
  memberCount: number;
};


export type GroupMemberListItem = {
  id: number;
  userId: number;
  name: string;
  username: string;
  role: string;
  photo: string | null;
  joinedAt: Date;
};

export type GroupJoinRequestListItem = {
  id: number;
  userId: number;
  name: string;
  photo: string | null;
  createdAt: Date;
};

export type GroupChatMessage = {
  id: number;
  content: string;
  imageUrl: string | null;
  createdAt: Date;
  updatedAt: Date | null;
  deletedAt: Date | null;
  senderId: number;
  senderName: string;
  isSystem: boolean;
  sharedEvent?: {
    id: number;
    title: string;
    description: string;
    coverImage: string | null;
    startDate: string;
    startTime: string;
    endDate: string;
    endTime: string;
    location: string;
    isOnline: boolean;
    status: string;
    creatorId: number;
    creatorName: string;
    creatorPhoto: string | null;
    groupName: string | null;
    groupPhoto: string | null;
    participantCount: number;
    isJoined: boolean;
  } | null;
};

export type GroupEventSummary = {
  id: number;
  title: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  status: string;
};

