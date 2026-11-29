import { requireRole } from "@/lib/auth/guards";
import { SellerMenu } from "@/components/marketplace/seller-menu";
import { getSellerDashboard } from "@/modules/marketplace/queries";

export const metadata = { title: "Menu Jual" };

export default async function SellerMenuPage() {
  const { user } = await requireRole(["USER", "MODERATOR"]);
  const { listings, stats, insight } = await getSellerDashboard(user.id);
  return <SellerMenu listings={listings} stats={stats} insight={insight} />;
}
