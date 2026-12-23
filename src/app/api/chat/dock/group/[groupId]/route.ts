import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/guards";
import { getGroupDetail, getGroupMessages } from "@/modules/group/queries";

export async function GET(
  _request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  const viewer = await getCurrentUser();
  if (!viewer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { groupId: rawGroupId } = await context.params;
  const groupId = Number(rawGroupId);
  if (!Number.isInteger(groupId) || groupId <= 0) {
    return NextResponse.json({ error: "ID grup tidak valid" }, { status: 400 });
  }

  const detail = await getGroupDetail(groupId, viewer.id);
  if (!detail) {
    return NextResponse.json({ error: "Grup tidak ditemukan" }, { status: 404 });
  }

  const messages = await getGroupMessages(groupId, viewer.id);
  return NextResponse.json({
    currentUserId: viewer.id,
    messages: messages.map((msg) => ({
      id: msg.id,
      content: msg.content,
      imageUrl: msg.imageUrl,
      createdAt: msg.createdAt.toISOString(),
      senderId: msg.senderId,
      senderName: msg.senderName,
      isSystem: msg.isSystem,
      isMine: msg.senderId === viewer.id,
    })),
  });
}
