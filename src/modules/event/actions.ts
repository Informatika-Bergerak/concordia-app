"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { emitGroupEvent } from "@/lib/realtime/group-events";
import { emitEventUpdate } from "@/lib/realtime/event-events";

const eventInput = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(5000),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  location: z.string().trim().min(1).max(300),
  isOnline: z.boolean(),
  groupId: z.coerce.number().int().positive().nullable(),
  groupName: z.string().trim().max(100).nullable(),
  category: z.string().trim().min(1).max(50),
  coverImage: z.string().nullable(),
});

const idInput = z.object({ eventId: z.coerce.number().int().positive() });

function date(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

export async function createEventAction(input: unknown) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = eventInput.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Data event tidak valid" };
  const value = parsed.data;
  if (value.groupId !== null) {
    const membership = await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: value.groupId, userId: user.id } }, select: { group: { select: { name: true } } } });
    if (!membership) return { ok: false as const, error: "Kamu belum bergabung dengan grup tersebut" };
    value.groupName = membership.group.name;
  }
  if (new Date(`${value.endDate}T${value.endTime}`) < new Date(`${value.startDate}T${value.startTime}`)) {
    return { ok: false as const, error: "Tanggal dan waktu selesai tidak boleh sebelum tanggal mulai" };
  }

  const event = await prisma.event.create({
    data: {
      ...value,
      startDate: date(value.startDate),
      endDate: date(value.endDate),
      creatorId: user.id,
      participants: { create: { userId: user.id } },
    },
    select: { id: true },
  });
  revalidatePath("/event");
  revalidatePath("/disukai");
  if (value.groupId !== null) {
    revalidatePath(`/grup/${value.groupId}`);
    emitGroupEvent(value.groupId, "event.updated");
  }
  emitEventUpdate({ type: "event.created", eventId: event.id, groupId: value.groupId });
  return { ok: true as const, id: String(event.id) };
}

export async function updateEventAction(input: unknown) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = eventInput.extend({ eventId: z.coerce.number().int().positive() }).safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Data event tidak valid" };
  const { eventId, ...value } = parsed.data;
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { creatorId: true, groupId: true } });
  if (value.groupId !== null) {
    const membership = await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: value.groupId, userId: user.id } }, select: { group: { select: { name: true } } } });
    if (!membership) return { ok: false as const, error: "Kamu belum bergabung dengan grup tersebut" };
    value.groupName = membership.group.name;
  }
  if (!event || (event.creatorId !== user.id && user.role !== "ADMIN" && user.role !== "MODERATOR")) return { ok: false as const, error: "Tidak memiliki izin" };
  await prisma.event.update({ where: { id: eventId }, data: { ...value, startDate: date(value.startDate), endDate: date(value.endDate) } });
  revalidatePath("/event");
  revalidatePath("/disukai");
  const affectedGroupId = value.groupId ?? event.groupId;
  if (affectedGroupId !== null) {
    revalidatePath(`/grup/${affectedGroupId}`);
    emitGroupEvent(affectedGroupId, "event.updated");
  }
  emitEventUpdate({ type: "event.updated", eventId, groupId: affectedGroupId });
  return { ok: true as const };
}

export async function cancelEventAction(input: unknown) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = idInput.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Event tidak valid" };
  const event = await prisma.event.findUnique({ where: { id: parsed.data.eventId }, select: { creatorId: true, groupId: true } });
  if (!event || (event.creatorId !== user.id && user.role !== "ADMIN" && user.role !== "MODERATOR")) return { ok: false as const, error: "Tidak memiliki izin" };
  await prisma.event.update({ where: { id: parsed.data.eventId }, data: { status: "CANCELLED" } });
  revalidatePath("/event");
  revalidatePath("/disukai");
  if (event.groupId !== null) {
    revalidatePath(`/grup/${event.groupId}`);
    emitGroupEvent(event.groupId, "event.updated");
  }
  emitEventUpdate({ type: "event.cancelled", eventId: parsed.data.eventId, groupId: event.groupId });
  return { ok: true as const };
}

export async function deleteEventAction(input: unknown) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = idInput.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Event tidak valid" };
  const event = await prisma.event.findUnique({ where: { id: parsed.data.eventId }, select: { creatorId: true, groupId: true } });
  if (!event || (event.creatorId !== user.id && user.role !== "ADMIN" && user.role !== "MODERATOR")) return { ok: false as const, error: "Tidak memiliki izin" };
  await prisma.event.delete({ where: { id: parsed.data.eventId } });
  revalidatePath("/event");
  revalidatePath("/disukai");
  if (event.groupId !== null) {
    revalidatePath(`/grup/${event.groupId}`);
    emitGroupEvent(event.groupId, "event.updated");
  }
  emitEventUpdate({ type: "event.deleted", eventId: parsed.data.eventId, groupId: event.groupId });
  return { ok: true as const };
}

export async function toggleEventParticipationAction(input: unknown) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = idInput.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Event tidak valid" };
  const event = await prisma.event.findUnique({
    where: { id: parsed.data.eventId },
    select: {
      creatorId: true,
      status: true,
      groupId: true,
      startDate: true,
      startTime: true,
      endDate: true,
      endTime: true,
    },
  });
  if (!event) return { ok: false as const, error: "Event tidak ditemukan" };
  if (event.status === "CANCELLED") return { ok: false as const, error: "Event sudah dibatalkan" };
  const endDateStr = event.endDate.toISOString().slice(0, 10);
  const endAt = new Date(`${endDateStr}T${event.endTime}:00`);
  if (event.status === "COMPLETED" || (Number.isFinite(endAt.getTime()) && new Date() > endAt)) {
    return { ok: false as const, error: "Event sudah selesai, tidak dapat bergabung" };
  }
  if (event.creatorId === user.id) {
    return { ok: false as const, error: "Pembuat event tidak dapat bergabung atau keluar dari event sendiri" };
  }
  const where = { eventId_userId: { eventId: parsed.data.eventId, userId: user.id } };
  const existing = await prisma.eventParticipant.findUnique({ where });
  if (existing) await prisma.eventParticipant.delete({ where });
  else await prisma.eventParticipant.create({ data: { eventId: parsed.data.eventId, userId: user.id } });
  revalidatePath("/event");
  revalidatePath("/disukai");
  emitEventUpdate({ type: "event.participation", eventId: parsed.data.eventId, groupId: event.groupId });
  return { ok: true as const, joined: !existing };
}

export async function toggleEventInterestAction(input: unknown) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = idInput.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Event tidak valid" };
  const where = { eventId_userId: { eventId: parsed.data.eventId, userId: user.id } };
  const existing = await prisma.eventInterest.findUnique({ where });
  if (existing) await prisma.eventInterest.delete({ where });
  else await prisma.eventInterest.create({ data: { eventId: parsed.data.eventId, userId: user.id } });
  revalidatePath("/event");
  revalidatePath("/disukai");
  emitEventUpdate({ type: "event.interest", eventId: parsed.data.eventId });
  return { ok: true as const, interested: !existing };
}

const shareEventToGroupsInput = z.object({
  eventId: z.coerce.number().int().positive(),
  groupIds: z.array(z.coerce.number().int().positive()).min(1).max(50),
  eventUrl: z.string().trim().max(500).optional(),
});

function formatEventShareMessage(
  event: {
    id: number;
    title: string;
    description: string;
    startDate: Date;
    endDate: Date;
    startTime: string;
    endTime: string;
    location: string;
    isOnline: boolean;
    category: string;
    status: string;
  },
  eventUrl?: string,
) {
  const start = event.startDate.toISOString().slice(0, 10);
  const end = event.endDate.toISOString().slice(0, 10);
  const dateText = start === end ? start : `${start} s/d ${end}`;
  const modeText = event.status === "CANCELLED" ? "Dibatalkan" : event.isOnline ? "Online" : "Offline";
  const desc = event.description.length > 600 ? `${event.description.slice(0, 597)}...` : event.description;
  const link = eventUrl || `/event?event=${event.id}`;

  return [
    `📅 Event: ${event.title}`,
    `🏷️ Kategori: ${event.category} (${modeText})`,
    `🗓️ Tanggal: ${dateText}`,
    `⏰ Waktu: ${event.startTime} - ${event.endTime} WIB`,
    `📍 Lokasi: ${event.location}`,
    `📝 ${desc}`,
    `🔗 ${link}`,
  ]
    .join("\n")
    .slice(0, 2000);
}

/** Shares an event's details directly into one or more joined group chats. */
export async function shareEventToGroupsAction(input: unknown) {
  const { user } = await requireRole(["USER", "MODERATOR", "ADMIN"]);
  const parsed = shareEventToGroupsInput.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Pilih minimal satu grup tujuan" };

  const event = await prisma.event.findUnique({
    where: { id: parsed.data.eventId },
    select: {
      id: true,
      title: true,
      description: true,
      startDate: true,
      endDate: true,
      startTime: true,
      endTime: true,
      location: true,
      isOnline: true,
      category: true,
      status: true,
      groupId: true,
    },
  });
  if (!event) return { ok: false as const, error: "Event tidak ditemukan" };

  const requestedIds = Array.from(new Set(parsed.data.groupIds));
  const targetGroupIds = event.groupId !== null ? [event.groupId] : requestedIds;

  if (event.groupId !== null && !requestedIds.includes(event.groupId)) {
    return { ok: false as const, error: "Event grup hanya dapat dibagikan ke grup terkait" };
  }

  const memberships = await prisma.groupMember.findMany({
    where: { userId: user.id, groupId: { in: targetGroupIds } },
    select: { groupId: true },
  });
  if (memberships.length !== targetGroupIds.length) {
    return { ok: false as const, error: "Kamu bukan anggota dari salah satu grup yang dipilih" };
  }

  const content = formatEventShareMessage(event, parsed.data.eventUrl);
  const now = new Date();

  await prisma.$transaction(
    targetGroupIds.flatMap((groupId) => [
      prisma.groupMessage.create({
        data: { groupId, senderId: user.id, content },
      }),
      prisma.group.update({
        where: { id: groupId },
        data: { updatedAt: now },
      }),
    ]),
  );

  for (const groupId of targetGroupIds) {
    revalidatePath(`/grup/${groupId}`);
    emitGroupEvent(groupId, "message.created");
  }
  revalidatePath("/grup");

  return { ok: true as const, sentCount: targetGroupIds.length };
}
