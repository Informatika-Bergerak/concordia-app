import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { ListingForm } from "@/components/marketplace/listing-form";
import { getListingForEdit } from "@/modules/marketplace/queries";
import { isValidListingSlug } from "@/modules/marketplace/slug";

type Props = {
  params: Promise<{ slug: string }>;
};

export default async function EditListingPage({ params }: Props) {
  const { user } = await requireRole(["USER", "MODERATOR"]);
  const { slug } = await params;
  if (!isValidListingSlug(slug)) notFound();

  // Hanya penjual yang dapat mengedit; tawaran orang lain tidak dibedakan dari yang tidak ada.
  const data = await getListingForEdit(slug, user.id);
  if (!data) notFound();
  const { listing, photos } = data;

  return (
    <ListingForm
      mode="edit"
      listingId={listing.id}
      cancelHref={`/marketplace/jual/${listing.slug}`}
      initialPhotos={photos}
      initialValues={{
        title: listing.title,
        price: String(listing.price),
        category: listing.category,
        categoryOther: listing.categoryOther ?? "",
        condition: listing.condition,
        availability: listing.availability,
        description: listing.description,
        location: listing.location,
        allowCod: listing.allowCod,
        allowShipping: listing.allowShipping,
      }}
    />
  );
}
