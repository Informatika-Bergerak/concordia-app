import { notFound } from "next/navigation";
import { ProfilePage } from "@/components/profile/profile-page";
import { requireRole } from "@/lib/auth/guards";
import { getProfileById, getProfileRecommendations } from "@/modules/profile/queries";

export default async function PublicProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { user: viewer } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const { id } = await params;
  const profileId = Number(id);

  if (!Number.isInteger(profileId) || profileId <= 0) notFound();

  const profile = await getProfileById(profileId);
  if (!profile) notFound();

  const recommendations = await getProfileRecommendations(profile.id);

  return (
    <ProfilePage
      user={profile}
      viewerId={viewer.id}
      viewerRole={viewer.role}
      tab="threads"
      threads={[]}
      liked={[]}
      replies={[]}
      groups={[]}
      isOwnProfile={profile.id === viewer.id}
      recommendations={recommendations}
    />
  );
}
