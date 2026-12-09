import { notFound } from "next/navigation";
import { MarketplaceChatRoom } from "@/components/chat/marketplace-chat-room";
import { requireRole } from "@/lib/auth/guards";
import { getConversation } from "@/modules/marketplace/queries";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function MarketplaceChatPage({ params }: PageProps) {
  const { user } = await requireRole(["USER", "MODERATOR"]);
  const { id } = await params;

  if (!/^\d{1,9}$/.test(id)) notFound();
  const conversation = await getConversation(Number(id), user);
  if (!conversation) notFound();

  return <MarketplaceChatRoom conversation={conversation} />;
}
