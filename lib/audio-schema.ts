import { z } from "zod";

export const generatedAudioLineSchema = z.object({
  speaker: z.enum(["host", "expert"]),
  text: z.string(),
  audioUrl: z.string().optional(),
});

export const generatedAudioScriptSchema = z.object({
  title: z.string(),
  lines: z.array(generatedAudioLineSchema),
  audioUrl: z.string().optional(),
});

export const storedAudioScriptSchema = generatedAudioScriptSchema;

export type GeneratedAudioLine = z.infer<typeof generatedAudioLineSchema>;
export type GeneratedAudioScript = z.infer<typeof generatedAudioScriptSchema>;
