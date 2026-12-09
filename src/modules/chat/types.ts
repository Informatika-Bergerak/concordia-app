import type { Role, UserType } from "@/generated/prisma/enums";

export type ChatPartner = {
  id: number;
  username: string;
  name: string;
  fotoProfil: string | null;
  jurusan: string | null;
  role: Role;
  userType: UserType | null;
};

export type DirectConversationSummary = {
  id: number;
  partner: ChatPartner;
  lastMessage: string | null;
  lastMessageIsMine: boolean;
  lastMessageAt: string;
  unread: number;
};

export type DirectChatMessageItem = {
  id: number;
  senderId: number;
  senderName: string;
  senderPhoto: string | null;
  content: string;
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
  isEdited: boolean;
  isMine: boolean;
};

export type DirectConversationDetail = {
  id: number | null;
  partner: ChatPartner;
  isFriend: boolean;
  messages: DirectChatMessageItem[];
};

export type ChatUserCandidate = ChatPartner & {
  isFriend: boolean;
};
