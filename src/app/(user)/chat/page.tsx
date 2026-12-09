import { redirect } from "next/navigation";
import { ChatHub, type ChatGroupSummary } from "@/components/chat/chat-hub";
import { requireRole } from "@/lib/auth/guards";
import {
  getDirectConversations,
  getNewDirectConversation,
  searchChatCandidates,
} from "@/modules/chat/queries";
import { getUserGroups } from "@/modules/group/queries";
import { getAllMarketplaceConversations } from "@/modules/marketplace/queries";
import { canUseMarketplace } from "@/modules/marketplace/rules";

type PageProps = {
  searchParams: Promise<{ to?: string }>;
};

export default async function ChatPage({ searchParams }: PageProps) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const { to } = await searchParams;

  if (to) {
    const targetId = Number(to);
    if (Number.isInteger(targetId) && targetId > 0 && targetId !== user.id) {
      const target = await getNewDirectConversation(targetId, user.id);
      if (target?.kind === "existing") redirect(`/chat/${target.conversationId}`);
      if (target?.kind === "draft") redirect(`/chat/baru?to=${targetId}`);
    }
  }

  const showMarketplace = canUseMarketplace(user.role);

  const [rawGroups, conversations, candidates, marketplaceConversations] = await Promise.all([
    getUserGroups(user.id),
    getDirectConversations(user.id),
    searchChatCandidates(user.id, ""),
    showMarketplace ? getAllMarketplaceConversations(user.id) : Promise.resolve([]),
  ]);

  const groups: ChatGroupSummary[] = rawGroups.map((g) => ({
    id: g.id,
    name: g.name,
    photo: g.photo,
    memberCount: g.memberCount,
    createdAt: g.createdAt.toISOString(),
    lastMessage: g.lastMessage
      ? {
          content: g.lastMessage.content,
          senderName: g.lastMessage.senderName,
          createdAt: g.lastMessage.createdAt.toISOString(),
        }
      : null,
  }));

  return (
    <ChatHub
      groups={groups}
      conversations={conversations}
      marketplaceConversations={marketplaceConversations}
      showMarketplace={showMarketplace}
      initialCandidates={candidates}
    />
  );
}
