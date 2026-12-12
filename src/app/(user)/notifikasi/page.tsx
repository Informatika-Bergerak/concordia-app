import { Notifications } from "@/components/notification/notifications";
import { requireRole } from "@/lib/auth/guards";
import { getNotifications } from "@/modules/notification/queries";

export default async function NotificationsPage() {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  return <Notifications items={await getNotifications(user.id, user.role)} />;
}
