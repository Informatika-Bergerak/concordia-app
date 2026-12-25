import { AppShell } from "@/components/app-shell";
import { DashboardBarChart } from "@/components/dashboard-bar-chart";
import { requireRole } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { AdminUsersDataTable, type SerializedAdminUser } from "./admin-users-data-table";
import { getDisplayName } from "@/lib/users/display-name";

interface PageProps {
  searchParams: Promise<{
    q?: string;
    page?: string;
    pageSize?: string;
    role?: string;
  }>;
}

export default async function AdminPage({ searchParams }: PageProps) {
  const session = await requireRole(["ADMIN"]);

  const { q, page: pageParam, pageSize: sizeParam, role: roleParam } = await searchParams;
  const rawPage = Number(pageParam);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const rawSize = Number(sizeParam);
  const pageSize = [10, 25, 50, 100].includes(rawSize) ? rawSize : 10;
  const skip = (page - 1) * pageSize;

  const safeQ = q ? q.slice(0, 64) : undefined;
  const selectedRole = roleParam ?? "";

  let roleFilter = {};
  if (selectedRole === "ADMIN") {
    roleFilter = { role: "ADMIN" };
  } else if (selectedRole === "MODERATOR") {
    roleFilter = { role: "MODERATOR" };
  } else if (selectedRole === "DOSEN") {
    roleFilter = { role: "USER", userType: "DOSEN" };
  } else if (selectedRole === "MAHASISWA") {
    roleFilter = { role: "USER", userType: "MAHASISWA" };
  }

  const where = {
    ...roleFilter,
    ...(safeQ
      ? {
          OR: [
            { username: { contains: safeQ, mode: "insensitive" as const } },
            { name: { contains: safeQ, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5, 1);
  sixMonthsAgo.setHours(0, 0, 0, 0);

  const [totalAll, mahasiswaCount, dosenCount, stafCount, adminCount, moderatorCount, users, total, recentAccounts, reportCounts, eventModerationCounts] =
    await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { role: "USER", userType: "MAHASISWA" } }),
      prisma.user.count({ where: { role: "USER", userType: "DOSEN" } }),
      prisma.user.count({ where: { role: { not: "USER" } } }),
      prisma.user.count({ where: { role: "ADMIN" } }),
      prisma.user.count({ where: { role: "MODERATOR" } }),
      prisma.user.findMany({
        where,
        orderBy: [{ role: "desc" }, { name: "asc" }],
        skip,
        take: pageSize,
        select: {
          id: true,
          username: true,
          name: true,
          nickname: true,
          role: true,
          userType: true,
          createdAt: true,
        },
      }),
      prisma.user.count({ where }),
      prisma.user.findMany({
        where: { createdAt: { gte: sixMonthsAgo } },
        select: { createdAt: true },
      }),
      prisma.report.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.event.groupBy({ by: ["moderationStatus"], _count: { _all: true } }),
    ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const stats = [
    { label: "Total akun", num: totalAll },
    { label: "Mahasiswa", num: mahasiswaCount },
    { label: "Dosen", num: dosenCount },
    { label: "Admin & moderator", num: stafCount },
  ];
  const accountChart = [
    { label: "Mahasiswa", value: mahasiswaCount },
    { label: "Dosen", value: dosenCount },
    { label: "Admin", value: adminCount },
    { label: "Moderator", value: moderatorCount },
  ];
  const monthFormatter = new Intl.DateTimeFormat("id-ID", { month: "short" });
  const accountGrowthChart = Array.from({ length: 6 }, (_, index) => {
    const month = new Date();
    month.setMonth(month.getMonth() - 5 + index, 1);
    const value = recentAccounts.filter((account) => (
      account.createdAt.getFullYear() === month.getFullYear()
      && account.createdAt.getMonth() === month.getMonth()
    )).length;
    return { label: monthFormatter.format(month), value };
  });
  const reportStatusLabels: Record<string, string> = {
    UNVERIFIED: "Belum diverifikasi", VERIFIED: "Terverifikasi", IN_PROGRESS: "Diproses",
    RESOLVED: "Selesai", REJECTED: "Ditolak", CLOSED: "Ditutup",
  };
  const reportStatusChart = reportCounts.map((item) => ({
    label: reportStatusLabels[item.status],
    value: item._count._all,
  }));
  const eventModerationLabels: Record<string, string> = {
    PENDING: "Menunggu", APPROVED: "Disetujui", REJECTED: "Ditolak",
  };
  const eventModerationChart = eventModerationCounts.map((item) => ({
    label: eventModerationLabels[item.moderationStatus],
    value: item._count._all,
  }));

  const serializedUsers: SerializedAdminUser[] = users.map((u) => ({
    id: u.id,
    username: u.username,
    name: getDisplayName(u.nickname, u.name),
    role: u.role,
    userType: u.userType,
    createdAt: u.createdAt.toISOString(),
  }));

  return (
    <AppShell user={session.user}>
      <h1 className="page-title">Dashboard</h1>
      <p className="page-sub">Ringkasan data pengguna ConCordia.</p>

      <div className="grid">
        {stats.map((s) => (
          <div className="card stat" key={s.label}>
            <div className="num">{s.num}</div>
            <div className="label">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="dashboard-chart-grid">
        <DashboardBarChart title="Komposisi akun" description="Jumlah pengguna berdasarkan peran aktif." items={accountChart} />
        <DashboardBarChart title="Akun baru" description="Pendaftaran akun dalam enam bulan terakhir." items={accountGrowthChart} />
        <DashboardBarChart title="Status laporan" description="Distribusi seluruh laporan berdasarkan tahap penanganan." items={reportStatusChart} />
        <DashboardBarChart title="Moderasi event" description="Status keputusan untuk seluruh pengajuan event." items={eventModerationChart} />
      </div>

      <AdminUsersDataTable
        users={serializedUsers}
        total={total}
        totalPages={totalPages}
        currentPage={page}
        pageSize={pageSize}
        currentRole={selectedRole}
        currentQuery={q ?? ""}
      />
    </AppShell>
  );
}
