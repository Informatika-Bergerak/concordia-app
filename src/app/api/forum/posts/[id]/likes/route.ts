import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { getDisplayName } from "@/lib/users/display-name";

type ParamsContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: ParamsContext) {
  const viewer = await getCurrentUser();
  if (!viewer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const postId = Number(id);
  if (!Number.isInteger(postId) || postId <= 0) {
    return NextResponse.json({ error: "Postingan tidak valid" }, { status: 400 });
  }

  const post = await prisma.forumPost.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true, author: { select: { isProfilePrivate: true } } },
  });
  if (!post || (post.author.isProfilePrivate && post.authorId !== viewer.id)) {
    return NextResponse.json({ error: "Postingan tidak ditemukan" }, { status: 404 });
  }

  const rows = await prisma.forumPostLike.findMany({
    where: {
      postId,
      OR: [{ userId: viewer.id }, { user: { isProfilePrivate: false } }],
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      user: {
        select: {
          id: true,
          name: true,
          nickname: true,
          username: true,
          fotoProfil: true,
          jurusan: true,
          role: true,
          userType: true,
        },
      },
    },
  });

  const likers = rows.map(({ user }) => ({
    id: user.id,
    name: getDisplayName(user.nickname, user.name),
    username: user.username,
    fotoProfil: user.fotoProfil,
    jurusan: user.jurusan,
    role: user.role,
    userType: user.userType,
  }));

  return NextResponse.json({ likers });
}
