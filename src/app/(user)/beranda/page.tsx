import { ForumFeed } from "@/components/forum/forum-feed";
import { getFeed } from "@/modules/forum/queries";
import { getCurrentUser } from "@/lib/auth/guards";
import { mockEvents } from "@/modules/event/mock";

export default async function BerandaPage() {
  const [posts, user] = await Promise.all([getFeed(), getCurrentUser()]);

  return (
    <ForumFeed
      initialPosts={posts}
      user={{
        id: user?.id,
        name: user?.name ?? "Pengguna",
        fotoProfil: user?.fotoProfil,
        role: user?.role,
      }}
      events={mockEvents.map(({ title, startDate: date, startTime: time, location }) => ({
        title,
        date,
        time,
        location,
      }))}
    />
  );
}
