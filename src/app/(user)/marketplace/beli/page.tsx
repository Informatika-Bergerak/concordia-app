import { requireRole } from "@/lib/auth/guards";
import { BuyMenu } from "@/components/marketplace/buy-menu";
import { getBuyerDashboard } from "@/modules/marketplace/queries";

export const metadata = { title: "Menu Beli" };

export default async function BuyMenuPage() {
  const { user } = await requireRole(["USER", "MODERATOR"]);
  const { offers, saved, conversations } = await getBuyerDashboard(user.id);
  return <BuyMenu offers={offers} saved={saved} conversations={conversations} />;
}
