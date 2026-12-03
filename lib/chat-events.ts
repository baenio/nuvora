import { z } from "zod";

export const chatCitationSchema = z.object({
  marker: z.number().int().positive(),
  chunkId: z.string(),
  sourceId: z.string(),
  sourceTitle: z.string(),
  quote: z.string(),
  page: z.number().int().nullable(),
});

export const chatStreamEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("meta"),
    messageId: z.string(),
    citations: z.array(chatCitationSchema),
  }),
  z.object({
    type: z.literal("delta"),
    text: z.string(),
  }),
  z.object({
    type: z.literal("done"),
    messageId: z.string(),
    content: z.string(),
  }),
  z.object({
    type: z.literal("error"),
    message: z.string(),
  }),
]);

export const suggestionsResponseSchema = z.object({
  suggestions: z.array(z.string()),
});

export type ChatStreamEventPayload = z.infer<typeof chatStreamEventSchema>;
