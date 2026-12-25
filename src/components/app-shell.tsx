import Link from "next/link";
import { LayoutDashboard, ShieldCheck, Users, FileText, ScrollText, Bell, KeyRound, LogOut } from "lucide-react";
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
  const isStaff = user.role === "ADMIN" || user.role === "MODERATOR";

  return (
    <>
      {isStaff && (
        <RealtimeRefresh
          topics={[user.role === "ADMIN" ? topics.reportsAdmin : topics.reportsModerators]}
          includeUser
          types={user.role === "ADMIN" ? ["report.", "event.moderation"] : ["report.created", "event.moderation"]}
        />
      )}
      <header className={isStaff ? "topbar staff-sidebar" : "topbar"}>
        <Link href={user.role === "ADMIN" ? "/admin" : user.role === "MODERATOR" ? "/moderator" : "/beranda"} className="brand">
          <span className="brand-mark">C</span>
          <span>ConCordia <small>CMS</small></span>
        </Link>

        <nav className="nav" aria-label="Navigasi panel">
          {!isStaff && <AppShellNavLink href="/beranda"><LayoutDashboard size={16} />Beranda</AppShellNavLink>}
          {user.role === "ADMIN" && <AppShellNavLink href="/admin"><LayoutDashboard size={16} />Dashboard</AppShellNavLink>}
          {(user.role === "MODERATOR" || user.role === "ADMIN") && <AppShellNavLink href="/moderator"><ShieldCheck size={16} />Moderasi</AppShellNavLink>}
          {user.role === "ADMIN" && <AppShellNavLink href="/admin/laporan"><FileText size={16} />Laporan</AppShellNavLink>}
          {user.role === "ADMIN" && <AppShellNavLink href="/admin/users"><Users size={16} />Akun</AppShellNavLink>}
          {user.role === "ADMIN" && <AppShellNavLink href="/admin/audit-logs"><ScrollText size={16} />Aktivitas</AppShellNavLink>}
        </nav>

        <div className="user-box">
          <AppShellNavLink href="/notifikasi"><Bell size={16} /><span className="notification-label">Notifikasi</span>{unreadNotificationCount > 0 && <b>{unreadNotificationCount > 99 ? "99+" : unreadNotificationCount}</b>}</AppShellNavLink>
          <span className="user-name">{user.name}</span>
          <span className={badge.cls}>{badge.label}</span>
          <Link href="/change-password" className="btn btn-ghost" aria-label="Ganti password"><KeyRound size={16} /><span>Ganti password</span></Link>
          <form action={async () => { "use server"; await signOut({ redirectTo: "/login" }); }}>
            <button type="submit" className="btn btn-ghost" aria-label="Keluar"><LogOut size={16} /><span>Keluar</span></button>
          </form>
        </div>
      </header>

      <main className={isStaff ? "container staff-content" : "container"}>{children}</main>
    </>
  );
}
