import { z } from "zod";
import { MAX_DIRECT_MESSAGE_LENGTH } from "./rules";

const messageBody = z.object({
  content: z.string().max(MAX_DIRECT_MESSAGE_LENGTH, "Pesan terlalu panjang").optional().default(""),
  imageUrl: z.string().url("URL media tidak valid").optional(),
});

export const startDirectChatSchema = messageBody
  .extend({
    recipientId: z.coerce.number().int().positive("Penerima tidak valid"),
  })
  .refine((d) => d.content.trim().length > 0 || Boolean(d.imageUrl), {
    message: "Pesan tidak boleh kosong",
  });

export const sendDirectMessageSchema = messageBody
  .extend({
    conversationId: z.coerce.number().int().positive("Percakapan tidak valid"),
  })
  .refine((d) => d.content.trim().length > 0 || Boolean(d.imageUrl), {
    message: "Pesan tidak boleh kosong",
  });

export const editDirectMessageSchema = z.object({
  conversationId: z.coerce.number().int().positive(),
  messageId: z.coerce.number().int().positive(),
  content: z.string().trim().min(1, "Pesan tidak boleh kosong").max(MAX_DIRECT_MESSAGE_LENGTH, "Pesan terlalu panjang"),
});

export const deleteDirectMessageSchema = z.object({
  conversationId: z.coerce.number().int().positive(),
  messageId: z.coerce.number().int().positive(),
});
