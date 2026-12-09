import { z } from "zod";

const mediaFields = z.object({
  url: z.string().url(),
  publicId: z.string().regex(/^concordia\/forum\/[A-Za-z0-9-]+$/, "Media postingan tidak valid"),
  format: z.string().max(20).optional(),
  bytes: z.number().int().positive().max(20 * 1024 * 1024).optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

const postAttachmentSchema = z.object({
  label: z.string().trim().max(120),
  url: z.string().url().max(500).optional(),
}).strict();

const pollSchema = z.object({
  question: z.string().trim().min(1).max(180),
  options: z.array(z.string().trim().min(1).max(80)).min(2).max(4),
}).strict();

const imageSchema = mediaFields.refine(
  (media) => media.url.includes(media.publicId),
  "Media postingan tidak valid",
);

const videoFields = mediaFields.extend({
  bytes: z.number().int().positive().max(50 * 1024 * 1024).optional(),
});
const videoSchema = videoFields.refine(
  (media) => media.url.includes(media.publicId),
  "Media postingan tidak valid",
);

const GIPHY_URL_PATTERN = /^https:\/\/([a-z0-9-]+\.)?giphy\.com\//i;

const giphyGifSchema = z.object({
  provider: z.literal("giphy"),
  id: z.string().trim().min(1).max(100),
  url: z.string().url().max(500).refine((url) => GIPHY_URL_PATTERN.test(url), "URL GIF Giphy tidak valid"),
  title: z.string().trim().max(200).optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

export const createPostSchema = z.object({
  text: z.string().trim().max(2000).default(""),
  mentionUserIds: z.array(z.number().int().positive()).max(10).default([]),
  image: imageSchema.nullish(),
  video: videoSchema.nullish(),
  gif: giphyGifSchema.nullish(),
  location: postAttachmentSchema.nullish(),
  latitude: z.number().finite().min(-90).max(90).nullish(),
  longitude: z.number().finite().min(-180).max(180).nullish(),
  event: z.object({
    title: z.string().trim().min(1).max(160),
    date: z.string().trim().max(30),
    time: z.string().trim().max(30),
    location: z.string().trim().max(160),
    url: z.string().url().max(500).optional(),
  }).strict().nullish(),
  poll: pollSchema.nullish(),
}).strict().superRefine((value, ctx) => {
  if (!value.text && !value.image && !value.video && !value.gif) {
    ctx.addIssue({
      code: "custom",
      path: ["text"],
      message: "Tulis sesuatu atau tambahkan media sebelum mengirim postingan.",
    });
  }
  if ((value.latitude === null) !== (value.longitude === null)) {
    ctx.addIssue({ code: "custom", path: ["location"], message: "Koordinat lokasi harus lengkap." });
  }
  if (value.poll) {
    const options = value.poll.options.map((option) => option.toLowerCase());
    if (new Set(options).size !== options.length) {
      ctx.addIssue({ code: "custom", path: ["poll", "options"], message: "Pilihan polling tidak boleh sama." });
    }
  }
});

export const forumImageSchema = imageSchema;
export const forumVideoSchema = videoSchema;

export const postIdSchema = z.object({ postId: z.number().int().positive() });
export const pollVoteSchema = z.object({
  pollId: z.number().int().positive(),
  optionId: z.number().int().positive(),
});
export const commentIdSchema = z.object({ commentId: z.number().int().positive() });

export const editPostSchema = z.object({
  postId: z.number().int().positive(),
  text: z.string().trim().min(1, "Postingan tidak boleh kosong.").max(2000),
});

export const editCommentSchema = z.object({
  commentId: z.number().int().positive(),
  text: z.string().trim().max(500),
});

const uploadedCommentGifSchema = z.object({
  url: z.string().url(),
  publicId: z.string().regex(/^concordia\/forumComments\/[A-Za-z0-9-]+$/, "GIF komentar tidak valid"),
  format: z.string().max(20).optional(),
  bytes: z.number().int().positive().max(4 * 1024 * 1024).optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
}).refine((media) => media.url.includes(media.publicId), "GIF komentar tidak valid");

const commentGifSchema = z.union([giphyGifSchema, uploadedCommentGifSchema]);

export const createCommentSchema = postIdSchema.extend({
  text: z.string().trim().max(500).default(""),
  parentId: z.number().int().positive().nullable().optional(),
  mentionUserIds: z.array(z.number().int().positive()).max(10).default([]),
  gif: commentGifSchema.nullish(),
}).superRefine((value, ctx) => {
  if (!value.text && !value.gif) {
    ctx.addIssue({
      code: "custom",
      path: ["text"],
      message: "Komentar atau GIF tidak boleh kosong.",
    });
  }
});

export type CreatePostInput = z.infer<typeof createPostSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
