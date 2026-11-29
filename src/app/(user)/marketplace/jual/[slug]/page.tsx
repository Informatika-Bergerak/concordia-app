import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { SellerListingView } from "@/components/marketplace/seller-listing-view";
import { getSellerListing } from "@/modules/marketplace/queries";
import { isValidListingSlug } from "@/modules/marketplace/slug";

type Props = {
  params: Promise<{ slug: string }>;
};

export default async function SellerListingPage({ params }: Props) {
  const { user } = await requireRole(["USER", "MODERATOR"]);
  const { slug } = await params;
  if (!isValidListingSlug(slug)) notFound();

  // Hanya penjual yang dapat membuka halaman kelola; tawaran orang lain tidak dibedakan dari yang tidak ada.
  const data = await getSellerListing(slug, user.id);
  if (!data) notFound();

  return <SellerListingView listing={data.listing} comments={data.comments} conversations={data.conversations} insight={data.insight} />;
}
