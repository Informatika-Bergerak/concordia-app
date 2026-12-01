import { notFound } from "next/navigation";
import { after } from "next/server";
import { requireRole } from "@/lib/auth/guards";
import { ListingDetailView } from "@/components/marketplace/listing-detail";
import { getListingPage, recordListingView } from "@/modules/marketplace/queries";
import { isValidListingSlug } from "@/modules/marketplace/slug";

type Props = {
  params: Promise<{ slug: string }>;
};

export default async function ListingDetailPage({ params }: Props) {
  const { user } = await requireRole(["USER", "MODERATOR"]);
  const { slug } = await params;
  if (!isValidListingSlug(slug)) notFound();

  const data = await getListingPage(slug, user);
  if (!data) notFound();

  // Kunjungan penjual sendiri tidak dihitung. Pencatatan (hitungan dan riwayat dilihat pembeli) dilakukan
  // setelah respons terkirim.
  if (!data.isOwner) after(() => recordListingView(data.listing.id, user.id));

  return (
    <ListingDetailView
      listing={data.listing}
      isOwner={data.isOwner}
      isActive={data.isActive}
      saved={data.saved}
      comments={data.comments}
      conversationId={data.conversationId}
    />
  );
}
