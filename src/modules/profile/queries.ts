import "server-only";

import { prisma } from "@/lib/db";
import { getDisplayName } from "@/lib/users/display-name";
import type { Role, UserType } from "@/generated/prisma/enums";

export type ProfileRecord = {
  id: number;
  username: string;
  name: string;
  nickname: string | null;
  role: Role;
  userType: UserType | null;
  fotoProfil: string | null;
  fotoSampul: string | null;
  jurusan: string | null;
  bio: string | null;
  trustScore: number;
  isActive: boolean;
  isProfilePrivate: boolean;
  createdAt: Date;
};

const profileSelect = {
  id: true,
  username: true,
  name: true,
  nickname: true,
  role: true,
  userType: true,
  fotoProfil: true,
  fotoSampul: true,
  jurusan: true,
  bio: true,
  trustScore: true,
  isActive: true,
  isProfilePrivate: true,
  createdAt: true,
} as const;

export async function getProfileById(id: number): Promise<ProfileRecord | null> {
  const profile = await prisma.user.findFirst({
    where: { id, isActive: true },
    select: profileSelect,
  });

  return profile;
}

export async function getProfileRecommendations(excludeId: number) {
  const people = await prisma.user.findMany({
    where: { id: { not: excludeId }, isActive: true, role: "USER" },
    select: { id: true, name: true, nickname: true, jurusan: true, fotoProfil: true },
    orderBy: { name: "asc" },
    take: 3,
  });

  return people.map((person) => ({
    ...person,
    name: getDisplayName(person.nickname, person.name),
  }));
}
