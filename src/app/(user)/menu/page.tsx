import { getCurrentUser } from "@/lib/auth/guards";
import { redirect } from "next/navigation";
import { MenuContent } from "@/components/menu/menu-content";
import { getUnreadReportStatusNotificationCount } from "@/modules/report/queries";

export default async function MenuPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const unreadNotificationCount = await getUnreadReportStatusNotificationCount(user.id);

  return (
    <MenuContent
      user={{ name: user.name, fotoProfil: user.fotoProfil, role: user.role, userType: user.userType }}
      unreadNotificationCount={unreadNotificationCount}
    />
  );
}
