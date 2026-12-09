import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { ConversationView } from "@/components/marketplace/conversation-view";
import { getConversation, getNewConversation } from "@/modules/marketplace/queries";
import { isValidListingSlug } from "@/modules/marketplace/slug";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ listing?: string; from?: string }>;
};

export default async function ConversationPage({ params, searchParams }: Props) {
  const { user } = await requireRole(["USER", "MODERATOR"]);
  const { id } = await params;

  // /marketplace/pesan/baru?listing=<slug>: percakapan yang sudah ada dibuka, selain itu tampil percakapan kosong.
  if (id === "baru") {
    const { listing: slug } = await searchParams;
    if (!slug || !isValidListingSlug(slug)) notFound();
    const draft = await getNewConversation(slug, user);
    if (!draft) notFound();
    if (draft.kind === "existing") redirect(`/marketplace/pesan/${draft.conversationId}`);
    return <ConversationView conversation={draft.conversation} backHref={`/marketplace/${slug}`} />;
  }

  if (!/^\d{1,9}$/.test(id)) notFound();
  const conversation = await getConversation(Number(id), user);
  if (!conversation) notFound();

  const { from } = await searchParams;
  const backHref =
    from === "chat"
      ? "/chat"
      : conversation.viewerIsSeller
        ? `/marketplace/jual/${conversation.listing.slug}`
        : "/marketplace/beli";
  return <ConversationView conversation={conversation} backHref={backHref} />;
}
