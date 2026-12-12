import "server-only";

import { prisma } from "@/lib/db";
import { publish } from "@/lib/realtime/hub";
import { topics } from "@/lib/realtime/topics";

export async function createNotification(input: {
  recipientId: number;
  kind: string;
  title: string;
  body: string;
  href?: string | null;
}): Promise<void> {
  await prisma.notification.create({ data: input });
  publish([topics.user(input.recipientId)], "notification.created");
}
