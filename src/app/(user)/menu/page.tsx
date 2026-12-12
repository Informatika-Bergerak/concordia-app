import { getCurrentUser } from "@/lib/auth/guards";
import { redirect } from "next/navigation";
import { MenuContent } from "@/components/menu/menu-content";
import { getNavigationBadgeCounts } from "@/modules/navigation/badges";

export default async function MenuPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const badgeCounts = await getNavigationBadgeCounts(user.id, user.role);

  return (
    <MenuContent
      user={{ name: user.name, fotoProfil: user.fotoProfil, role: user.role, userType: user.userType }}
      badgeCounts={badgeCounts}
    />
  );
}
