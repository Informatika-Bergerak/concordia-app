import { ReportNotifications } from "@/components/report/report-notifications";
import styles from "@/components/report/report.module.css";
import { requireRole } from "@/lib/auth/guards";
import { getReportStatusNotifications } from "@/modules/report/queries";
import { getEventModerationNotifications } from "@/modules/event/queries";

export default async function NotificationsPage() {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const [notifications, eventNotifications] = await Promise.all([
    getReportStatusNotifications(user.id, user.role),
    getEventModerationNotifications(user.id),
  ]);

  return (
    <section className={styles.page} aria-labelledby="notifications-title">
      <h1 className={styles.sectionHead} id="notifications-title">Notifikasi</h1>
      <ReportNotifications items={notifications} eventItems={eventNotifications} viewerRole={user.role} />
    </section>
  );
}
