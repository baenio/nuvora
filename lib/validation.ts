import { z } from "zod";
import { artifactKindSchema, artifactOptionsSchema } from "@/lib/artifacts";

const idSchema = z.string().min(1).max(64);
export const idParamSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/);
const titleSchema = z.string().trim().min(1, "Bitte gib einen Titel ein.").max(160);
const longTextSchema = z.string().trim().min(1, "Bitte gib einen Inhalt ein.").max(400_000);
const urlSchema = z
  .string()
  .trim()
  .url("Bitte gib eine gültige URL ein.")
  .refine((value) => value.startsWith("http://") || value.startsWith("https://"), {
    message: "Nur HTTP- und HTTPS-Adressen sind erlaubt.",
  });

export const notebookCreateSchema = z.object({
  title: titleSchema,
  description: z.string().trim().max(600).optional(),
});

export const notebookRenameSchema = z.object({
  notebookId: idSchema,
  title: titleSchema,
});

export const notebookIdSchema = z.object({
  notebookId: idSchema,
});

export const notebookUpdateSchema = z.object({
  notebookId: idSchema,
  title: titleSchema.optional(),
  description: z.string().trim().max(600).nullable().optional(),
  emoji: z.string().trim().min(1).max(8).optional(),
});

export const sourceDeleteSchema = z.object({
  sourceId: idSchema,
});

export const sourceRetrySchema = z.object({
  sourceId: idSchema,
});

export const textSourceSchema = z.object({
  notebookId: idSchema,
  title: titleSchema,
  content: longTextSchema,
});

export const urlSourceSchema = z.object({
  notebookId: idSchema,
  url: urlSchema,
  title: z.string().trim().max(300).optional(),
});

export const audioUploadUrlSchema = z.object({
  notebookId: idSchema,
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().max(120),
  fileSize: z
    .number()
    .int()
    .positive()
    .max(25 * 1024 * 1024),
});

export const audioSourceSchema = audioUploadUrlSchema.extend({
  mode: z.literal("audio"),
  storageKey: z.string().min(1).max(500),
  title: z.string().trim().max(300).optional(),
  transcriptionModel: z.string().max(120).optional(),
});

export const youtubeSourceSchema = z.object({
  notebookId: idSchema,
  url: urlSchema,
  title: z.string().trim().max(300).optional(),
});

export const noteCreateSchema = z.object({
  notebookId: idSchema,
  title: z.string().trim().min(1, "Bitte gib einen Titel ein.").max(200),
  content: z.string().trim().max(100_000).default(""),
});

export const noteUpdateSchema = z.object({
  noteId: idSchema,
  title: z.string().trim().min(1).max(200).optional(),
  content: z.string().trim().max(100_000).optional(),
  pinned: z.boolean().optional(),
});

export const noteIdSchema = z.object({ noteId: idSchema });

export const noteToSourceSchema = z.object({ noteId: idSchema });

export const chatRequestSchema = z.object({
  notebookId: idSchema,
  message: z.string().trim().min(1, "Bitte stelle eine Frage.").max(8_000),
  sourceIds: z.array(idSchema).max(200).default([]),
  model: z.string().max(120).optional(),
});

export const chatSuggestionsSchema = z.object({
  notebookId: idSchema,
  answer: z.string().trim().min(1).max(20_000),
  sourceIds: z.array(idSchema).max(200).default([]),
  messageId: idSchema.optional(),
  model: z.string().max(120).optional(),
});

export const studioKindSchema = z.enum([
  "SUMMARY",
  "STUDY_GUIDE",
  "FAQ",
  "TIMELINE",
  "BRIEFING",
  "TOC",
]);

export const studioGenerateSchema = z.object({
  notebookId: idSchema,
  kind: studioKindSchema,
});

export const artifactGenerateSchema = z
  .object({
    notebookId: idSchema,
    kind: artifactKindSchema,
    sourceIds: z.array(idSchema).max(200).default([]),
    noteIds: z.array(idSchema).max(200).default([]),
    options: artifactOptionsSchema.default({ focus: "", length: "standard" }),
    model: z.string().max(120).optional(),
    speechModel: z.string().max(120).optional(),
    videoModel: z.string().max(120).optional(),
    hostVoice: z.enum(["nova", "onyx", "alloy", "echo", "fable", "shimmer"]).optional(),
    expertVoice: z.enum(["nova", "onyx", "alloy", "echo", "fable", "shimmer"]).optional(),
  })
  .refine((value) => value.sourceIds.length + value.noteIds.length > 0, {
    message: "Wähle mindestens eine Quelle oder Notiz aus.",
  });

export const artifactSuggestionsSchema = z
  .object({
    notebookId: idSchema,
    kind: artifactKindSchema,
    sourceIds: z.array(idSchema).max(200).default([]),
    noteIds: z.array(idSchema).max(200).default([]),
    model: z.string().max(120).optional(),
  })
  .refine((value) => value.sourceIds.length + value.noteIds.length > 0, {
    message: "Wähle mindestens eine Quelle oder Notiz aus.",
  });

export const studioDeleteSchema = z.object({
  outputId: idSchema,
});

export const audioGenerateSchema = z.object({
  notebookId: idSchema,
});

export const audioDeleteSchema = z.object({
  audioId: idSchema,
});

export const mindMapGenerateSchema = z.object({
  notebookId: idSchema,
});

export const discoveryGenerateSchema = z.object({
  notebookId: idSchema,
});

export const discoveryAddSchema = z.object({
  notebookId: idSchema,
  title: z.string().trim().min(1).max(300),
  url: urlSchema,
  reason: z.string().trim().max(500).optional(),
  kind: z.string().trim().max(30).optional(),
});

export const shareTokenSchema = z.string().regex(/^[a-zA-Z0-9_-]{24,64}$/);

export const createShareSchema = z.object({ notebookId: idSchema });

export const sourceUploadFieldsSchema = z.object({
  notebookId: idSchema,
  kind: z.enum(["file", "audio"]),
});

export function firstZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Bitte prüfe deine Eingaben.";
}
