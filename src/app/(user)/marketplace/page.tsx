import { requireRole } from "@/lib/auth/guards";
import { MarketplaceBrowser } from "@/components/marketplace/marketplace-browser";
import { parseListingFilters } from "@/modules/marketplace/filters";
import { getListings } from "@/modules/marketplace/queries";

export const metadata = { title: "Marketplace" };

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function MarketplacePage({ searchParams }: Props) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const filters = parseListingFilters(await searchParams);
  const { items, hasMore } = await getListings(filters, user.id, user.role);
  return <MarketplaceBrowser listings={items} filters={filters} hasMore={hasMore} viewerRole={user.role} />;
}
