import type { ReactNode } from "react";
import { MobileShell } from "@/components/mobile/mobile-shell";
import { requireRole } from "@/lib/auth/guards";
import { getSuggestedPeople } from "@/modules/friends/queries";
import { getNavigationBadgeCounts } from "@/modules/navigation/badges";

export default async function UserLayout({ children }: { children: ReactNode }) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const [people, badgeCounts] = await Promise.all([
    getSuggestedPeople(6),
    getNavigationBadgeCounts(user.id, user.role),
  ]);

  return (
    <MobileShell
      user={{ name: user.name, fotoProfil: user.fotoProfil, role: user.role, userType: user.userType }}
      people={people}
      badgeCounts={badgeCounts}
    >
      {children}
    </MobileShell>
  );
}
