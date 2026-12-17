import { requireRole } from "@/lib/auth/guards";
import { MarketplaceBrowser } from "@/components/marketplace/marketplace-browser";
import { parseListingFilters } from "@/modules/marketplace/filters";
import { getListings, getOwnListings } from "@/modules/marketplace/queries";

export const metadata = { title: "Marketplace" };

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function MarketplacePage({ searchParams }: Props) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const filters = parseListingFilters(await searchParams);
  const [{ items, hasMore }, ownListings] = await Promise.all([
    getListings(filters, user.id, user.role, user.role !== "ADMIN"),
    user.role === "ADMIN" ? Promise.resolve([]) : getOwnListings(filters, user.id),
  ]);
  return <MarketplaceBrowser listings={items} ownListings={ownListings} filters={filters} hasMore={hasMore} viewerRole={user.role} />;
}
