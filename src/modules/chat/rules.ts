export const DIRECT_EDIT_WINDOW_MS = 30 * 60 * 1000;
export const MAX_DIRECT_MESSAGE_LENGTH = 2000;

export function canonicalPair(a: number, b: number): [number, number] {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a <= 0 || b <= 0 || a === b) {
    throw new Error("Pasangan pengguna tidak valid");
  }
  return a < b ? [a, b] : [b, a];
}

export function isDirectParticipant(
  userId: number,
  conv: { userOneId: number; userTwoId: number },
): boolean {
  return conv.userOneId === userId || conv.userTwoId === userId;
}

export function canMessageRecipient(
  senderId: number,
  recipient: { id: number; isActive: boolean } | null,
): string | null {
  if (!recipient || !recipient.isActive) return "Pengguna tidak ditemukan";
  if (recipient.id === senderId) return "Tidak dapat mengirim pesan ke diri sendiri";
  return null;
}

export function canEditDirectMessage(
  msg: { senderId: number; deletedAt: Date | null; createdAt: Date },
  viewerId: number,
  now = Date.now(),
): boolean {
  if (msg.senderId !== viewerId || msg.deletedAt !== null) return false;
  return now - new Date(msg.createdAt).getTime() <= DIRECT_EDIT_WINDOW_MS;
}

const REPLY_PREFIX_REGEX = /^\[\[reply:(\d+):([^:\]]*):([^\]]*)\]\]\n?([\s\S]*)$/;

export type DirectReplyMeta = {
  id: number;
  senderName: string;
  preview: string;
};

export function parseDirectReply(rawContent: string): { reply: DirectReplyMeta | null; body: string } {
  const match = rawContent.match(REPLY_PREFIX_REGEX);
  if (!match) return { reply: null, body: rawContent };
  try {
    return {
      reply: {
        id: Number(match[1]),
        senderName: decodeURIComponent(match[2]),
        preview: decodeURIComponent(match[3]),
      },
      body: match[4] ?? "",
    };
  } catch {
    return { reply: null, body: rawContent };
  }
}

export function formatDirectWithReply(body: string, reply: DirectReplyMeta | null): string {
  if (!reply) return body;
  const header = `[[reply:${reply.id}:${encodeURIComponent(reply.senderName)}:${encodeURIComponent(reply.preview)}]]`;
  return body ? `${header}\n${body}` : header;
}

export function isVideoMediaUrl(url: string): boolean {
  return /\/video\/upload\//i.test(url) || /\.(mp4|webm|mov)(\?|$)/i.test(url);
}

export function isGifMediaUrl(url: string | null): boolean {
  return Boolean(url && (/giphy\.com/i.test(url) || /\.gif(\?|$)/i.test(url)));
}

export function formatMessagePreview(content: string, imageUrl: string | null): string {
  const { body } = parseDirectReply(content);
  const trimmed = body.trim().replace(/\s+/g, " ");
  if (trimmed) return trimmed;
  if (imageUrl) {
    if (isVideoMediaUrl(imageUrl)) return "🎬 Video";
    if (isGifMediaUrl(imageUrl)) return "🎞️ GIF";
    return "📷 Foto";
  }
  return "Pesan";
}

export function formatChatTimestamp(date: Date, now = new Date()): string {
  const d = new Date(date);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  if (diffDays === 1) return "Kemarin";
  if (diffDays > 1 && diffDays < 7) return d.toLocaleDateString("id-ID", { weekday: "short" });
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "2-digit" });
}
