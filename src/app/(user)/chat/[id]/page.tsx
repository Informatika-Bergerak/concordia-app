import { notFound } from "next/navigation";
import { DirectChatRoom } from "@/components/chat/direct-chat-room";
import { requireRole } from "@/lib/auth/guards";
import { getDirectConversation } from "@/modules/chat/queries";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function DirectConversationPage({ params }: PageProps) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const { id } = await params;

  const conversationId = Number(id);
  if (!Number.isInteger(conversationId) || conversationId <= 0) notFound();

  const conversation = await getDirectConversation(conversationId, user.id);
  if (!conversation) notFound();

  return <DirectChatRoom initialConversation={conversation} currentUserId={user.id} />;
}
