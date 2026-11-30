import { getCurrentUser } from "@/lib/auth/guards";
import { getEvents, getJoinedGroups } from "@/modules/event/queries";
import { redirect } from "next/navigation";
import { EventPage } from "@/components/event/event-page";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ event?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [{ event: initialEventId }, events, joinedGroups] = await Promise.all([
    searchParams,
    getEvents(user.id),
    getJoinedGroups(user.id),
  ]);

  return (
    <EventPage
      initialEvents={events}
      joinedGroups={joinedGroups}
      initialEventId={initialEventId ?? null}
      currentUser={{
        id: user.id,
        name: user.name,
        fotoProfil: user.fotoProfil,
        jurusan: user.jurusan,
        role: user.role,
      }}
    />
  );
}
