import "server-only";

import type { Role } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { getUnreadEventModerationNotificationCount } from "@/modules/event/queries";
import { canUseMarketplace } from "@/modules/marketplace/rules";
import { getUnreadNotificationCount } from "@/modules/notification/queries";

export type NavigationBadgeCounts = {
  notifications: number;
  friends: number;
  groups: number;
  chat: number;
};

export async function getNavigationBadgeCounts(userId: number, role: Role): Promise<NavigationBadgeCounts> {
  const [notifications, eventNotifications, friends, groups, directUnread, marketplaceUnread] = await Promise.all([
    getUnreadNotificationCount(userId),
    getUnreadEventModerationNotificationCount(userId),
    prisma.friendRequest.count({ where: { recipientId: userId, status: "PENDING" } }),
    prisma.groupJoinRequest.count({
      where: { status: "PENDING", group: { members: { some: { userId, role: { in: ["OWNER", "ADMIN"] } } } } },
    }),
    prisma.directConversation.findMany({
      where: { OR: [{ userOneId: userId }, { userTwoId: userId }] },
      select: { userOneId: true, userOneUnread: true, userTwoUnread: true },
    }),
    canUseMarketplace(role)
      ? prisma.listingConversation.findMany({
          where: { OR: [{ buyerId: userId }, { listing: { sellerId: userId } }] },
          select: { buyerId: true, buyerUnread: true, sellerUnread: true, listing: { select: { sellerId: true } } },
        })
      : Promise.resolve([]),
  ]);

  const direct = directUnread.reduce(
    (total, conversation) => total + (conversation.userOneId === userId ? conversation.userOneUnread : conversation.userTwoUnread),
    0,
  );
  const marketplace = marketplaceUnread.reduce(
    (total, conversation) => total + (conversation.buyerId === userId ? conversation.buyerUnread : conversation.sellerUnread),
    0,
  );

  return { notifications: notifications + eventNotifications, friends, groups, chat: direct + marketplace };
}
