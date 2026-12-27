import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/guards";
import { getDirectConversations } from "@/modules/chat/queries";
import { getUserGroups } from "@/modules/group/queries";

export async function GET() {
  const viewer = await getCurrentUser();
  if (!viewer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [conversations, rawGroups] = await Promise.all([
    getDirectConversations(viewer.id),
    getUserGroups(viewer.id),
  ]);

  const groups = rawGroups.map((group) => ({
    id: group.id,
    name: group.name,
    photo: group.photo,
    memberCount: group.memberCount,
    createdAt: group.createdAt.toISOString(),
    lastMessage: group.lastMessage
      ? {
          content: group.lastMessage.content,
          senderName: group.lastMessage.senderName,
          createdAt: group.lastMessage.createdAt.toISOString(),
        }
      : null,
  }));

  return NextResponse.json({ conversations, groups });
}
