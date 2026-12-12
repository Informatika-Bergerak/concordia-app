import Link from "next/link";
import { signOut } from "@/auth";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { getUnreadReportStatusNotificationCount } from "@/modules/report/queries";
import { getUnreadEventModerationNotificationCount } from "@/modules/event/queries";
import { topics } from "@/lib/realtime/topics";
import { AppShellNavLink } from "./app-shell-nav-link";
import type { Role, UserType } from "@/generated/prisma/enums";

type AppUser = {
  id: number;
  name: string;
  username: string;
  role: Role;
  userType: UserType | null;
};

type Props = {
  user: AppUser;
  children: React.ReactNode;
};

function roleBadge(user: AppUser) {
  if (user.role === "ADMIN") return { label: "Admin", cls: "badge badge-admin" };
  if (user.role === "MODERATOR") return { label: "Moderator", cls: "badge badge-moderator" };
  if (user.userType === "DOSEN") return { label: "Dosen", cls: "badge badge-dosen" };
  return { label: "Mahasiswa", cls: "badge" };
}

export async function AppShell({ user, children }: Props) {
  const badge = roleBadge(user);
  const [unreadReportCount, unreadEventCount] = await Promise.all([
    getUnreadReportStatusNotificationCount(user.id),
    getUnreadEventModerationNotificationCount(user.id),
  ]);
  const unreadNotificationCount = unreadReportCount + unreadEventCount;

  return (
    <>
      {(user.role === "ADMIN" || user.role === "MODERATOR") && (
        <RealtimeRefresh
          topics={[user.role === "ADMIN" ? topics.reportsAdmin : topics.reportsModerators]}
          includeUser
          types={
            user.role === "ADMIN"
              ? ["report.", "event.moderation"]
              : ["report.created", "event.moderation"]
          }
        />
      )}
      <header className="topbar">
        <Link href="/" className="brand">ConCordia</Link>

        <nav className="nav">
          <AppShellNavLink href="/beranda">Beranda</AppShellNavLink>
          {user.role === "ADMIN" && <AppShellNavLink href="/admin">Dashboard</AppShellNavLink>}
          {(user.role === "MODERATOR" || user.role === "ADMIN") && (
            <AppShellNavLink href="/moderator">Moderasi</AppShellNavLink>
          )}
          {user.role === "ADMIN" && <AppShellNavLink href="/admin/laporan">Laporan</AppShellNavLink>}
          <AppShellNavLink href="/notifikasi">
            Notifikasi{unreadNotificationCount > 0 ? ` (${unreadNotificationCount > 99 ? "99+" : unreadNotificationCount})` : ""}
          </AppShellNavLink>
          {user.role === "ADMIN" && <AppShellNavLink href="/admin/users">Kelola Akun</AppShellNavLink>}
          {user.role === "ADMIN" && <AppShellNavLink href="/admin/audit-logs">Log Aktivitas</AppShellNavLink>}
        </nav>

        <div className="user-box">
          <span>{user.name}</span>
          <span className={badge.cls}>{badge.label}</span>
          <Link href="/change-password" className="btn btn-ghost">Ganti password</Link>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <button type="submit" className="btn btn-ghost">Keluar</button>
          </form>
        </div>
      </header>

      <main className="container">{children}</main>
    </>
  );
}
