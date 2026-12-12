import type { ReactNode } from "react";
import { MobileShell } from "@/components/mobile/mobile-shell";
import { requireRole } from "@/lib/auth/guards";
import { getSuggestedPeople } from "@/modules/friends/queries";
import { getUnreadReportStatusNotificationCount } from "@/modules/report/queries";
import { getUnreadEventModerationNotificationCount } from "@/modules/event/queries";

export default async function UserLayout({ children }: { children: ReactNode }) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const [people, unreadReportCount, unreadEventCount] = await Promise.all([
    getSuggestedPeople(6),
    getUnreadReportStatusNotificationCount(user.id),
    getUnreadEventModerationNotificationCount(user.id),
  ]);
  const unreadNotificationCount = unreadReportCount + unreadEventCount;

  return (
    <MobileShell
      user={{ name: user.name, fotoProfil: user.fotoProfil, role: user.role, userType: user.userType }}
      people={people}
      unreadNotificationCount={unreadNotificationCount}
    >
      {children}
    </MobileShell>
  );
}