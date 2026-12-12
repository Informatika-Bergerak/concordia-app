import { getCurrentUser } from "@/lib/auth/guards";
import { redirect } from "next/navigation";
import { MenuContent } from "@/components/menu/menu-content";
import { getUnreadReportStatusNotificationCount } from "@/modules/report/queries";
import { getUnreadEventModerationNotificationCount } from "@/modules/event/queries";

export default async function MenuPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [unreadReportCount, unreadEventCount] = await Promise.all([
    getUnreadReportStatusNotificationCount(user.id),
    getUnreadEventModerationNotificationCount(user.id),
  ]);
  const unreadNotificationCount = unreadReportCount + unreadEventCount;

  return (
    <MenuContent
      user={{ name: user.name, fotoProfil: user.fotoProfil, role: user.role, userType: user.userType }}
      unreadNotificationCount={unreadNotificationCount}
    />
  );
}
