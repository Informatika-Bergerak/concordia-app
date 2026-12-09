import { notFound, redirect } from "next/navigation";
import { DirectChatRoom } from "@/components/chat/direct-chat-room";
import { requireRole } from "@/lib/auth/guards";
import { getNewDirectConversation } from "@/modules/chat/queries";

type PageProps = {
  searchParams: Promise<{ to?: string }>;
};

export default async function NewDirectChatPage({ searchParams }: PageProps) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const { to } = await searchParams;

  const targetId = Number(to);
  if (!Number.isInteger(targetId) || targetId <= 0) notFound();

  const result = await getNewDirectConversation(targetId, user.id);
  if (!result) notFound();
  if (result.kind === "existing") redirect(`/chat/${result.conversationId}`);

  return <DirectChatRoom initialConversation={result.conversation} currentUserId={user.id} />;
}
