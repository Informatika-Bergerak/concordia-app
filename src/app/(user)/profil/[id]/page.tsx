import { notFound } from "next/navigation";
import { ProfilePage } from "@/components/profile/profile-page";
import { requireRole } from "@/lib/auth/guards";
import { getLikedPostsByUser, getPostsByAuthor, getRepliesByAuthor } from "@/modules/forum/queries";
import { getFriendRelationWith } from "@/modules/friends/queries";
import { getPublicGroupsByUser } from "@/modules/group/queries";
import { getProfileById, getProfileRecommendations } from "@/modules/profile/queries";

const VALID_TABS = ["threads", "liked", "replies", "groups"] as const;
type Tab = (typeof VALID_TABS)[number];

export default async function PublicProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string>>;
}) {
  const { user: viewer } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const [{ id }, resolvedSearchParams] = await Promise.all([params, searchParams]);
  const profileId = Number(id);

  if (!Number.isInteger(profileId) || profileId <= 0) notFound();

  const profile = await getProfileById(profileId);
  if (!profile) notFound();

  const rawTab = resolvedSearchParams.tab ?? "threads";
  const tab: Tab = (VALID_TABS as readonly string[]).includes(rawTab) ? (rawTab as Tab) : "threads";

  const isOwnProfile = profile.id === viewer.id;
  const isPrivateRestricted = profile.isProfilePrivate && !isOwnProfile;

  const [threads, liked, replies, groups, recommendations, friendStatus] = await Promise.all([
    !isPrivateRestricted && tab === "threads" ? getPostsByAuthor(profile.id) : Promise.resolve([]),
    !isPrivateRestricted && tab === "liked" ? getLikedPostsByUser(profile.id) : Promise.resolve([]),
    !isPrivateRestricted && tab === "replies" ? getRepliesByAuthor(profile.id) : Promise.resolve([]),
    !isPrivateRestricted && tab === "groups" ? getPublicGroupsByUser(profile.id, viewer.id) : Promise.resolve([]),
    getProfileRecommendations(profile.id),
    !isOwnProfile ? getFriendRelationWith(profile.id) : Promise.resolve(undefined),
  ]);

  return (
    <ProfilePage
      user={profile}
      viewerId={viewer.id}
      viewerRole={viewer.role}
      tab={tab}
      threads={threads}
      liked={liked}
      replies={replies}
      groups={groups}
      isOwnProfile={isOwnProfile}
      friendStatus={friendStatus}
      editUser={
        isOwnProfile
          ? {
              name: viewer.officialName,
              nickname: viewer.nickname,
              username: viewer.username,
              email: viewer.email,
              jurusan: viewer.jurusan,
              bio: viewer.bio,
              fotoProfil: viewer.fotoProfil,
              fotoSampul: viewer.fotoSampul,
              userType: viewer.userType,
              createdAt: viewer.createdAt,
            }
          : undefined
      }
      recommendations={recommendations}
    />
  );
}
