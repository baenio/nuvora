import { z } from "zod";

export const ARTIFACT_KINDS = [
  "AUDIO_OVERVIEW",
  "SLIDE_DECK",
  "VIDEO_OVERVIEW",
  "MIND_MAP",
  "REPORT",
  "FLASHCARDS",
  "QUIZ",
  "INFOGRAPHIC",
] as const;

export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

export const artifactOptionsSchema = z.object({
  focus: z.string().trim().max(500).optional().default(""),
  length: z.enum(["short", "standard", "long"]).optional().default("standard"),
  format: z.string().trim().max(60).optional(),
  count: z.number().int().min(3).max(20).optional(),
  difficulty: z.enum(["Leicht", "Mittel", "Schwer"]).optional(),
  style: z.string().trim().max(60).optional(),
});

export type ArtifactOptions = z.infer<typeof artifactOptionsSchema>;

export const artifactKindSchema = z.enum(ARTIFACT_KINDS);

export const ARTIFACT_LABELS: Record<ArtifactKind, string> = {
  AUDIO_OVERVIEW: "Audio-Übersicht",
  SLIDE_DECK: "Foliensatz",
  VIDEO_OVERVIEW: "Video-Übersicht",
  MIND_MAP: "Mindmap",
  REPORT: "Bericht",
  FLASHCARDS: "Lernkarten",
  QUIZ: "Quiz",
  INFOGRAPHIC: "Infografik",
};

export const ARTIFACT_DESCRIPTIONS: Record<ArtifactKind, string> = {
  AUDIO_OVERVIEW: "Ein gesprochener Podcast-Dialog aus deinen Quellen.",
  SLIDE_DECK: "Ein präsentationsfertiger Foliensatz mit Kernpunkten.",
  VIDEO_OVERVIEW: "Eine animierte Diashow mit gesprochener Erzählung.",
  MIND_MAP: "Themen, Quellen und Schlagwörter als visuelle Karte.",
  REPORT: "Ein strukturierter Bericht mit Einordnung und Quellenbezug.",
  FLASHCARDS: "Karteikarten zum aktiven Wiederholen.",
  QUIZ: "Ein Multiple-Choice-Quiz mit Erklärungen.",
  INFOGRAPHIC: "Zahlen, Fakten und Kernaussagen als visuelle Übersicht.",
};

export const slideSchema = z.object({
  title: z.string().min(1).max(120),
  bullets: z.array(z.string().min(1).max(240)).min(1).max(6),
});

export const slideDeckSchema = z.object({
  title: z.string().min(1).max(140),
  slides: z.array(slideSchema).min(3).max(12),
});

export const videoOverviewSchema = z.object({
  title: z.string().min(1).max(140),
  narration: z.string().min(80).max(4_000),
  slides: z.array(slideSchema).min(3).max(8),
});

export const flashcardsSchema = z.object({
  title: z.string().min(1).max(140),
  cards: z
    .array(
      z.object({
        front: z.string().min(1).max(200),
        back: z.string().min(1).max(600),
      }),
    )
    .min(4)
    .max(24),
});

export const quizSchema = z.object({
  title: z.string().min(1).max(140),
  questions: z
    .array(
      z.object({
        question: z.string().min(1).max(300),
        options: z.tuple([z.string(), z.string(), z.string(), z.string()]),
        answerIndex: z.number().int().min(0).max(3),
        explanation: z.string().min(1).max(500),
      }),
    )
    .min(4)
    .max(12),
});

export const infographicSchema = z.object({
  title: z.string().min(1).max(140),
  subtitle: z.string().max(240).optional().default(""),
  stats: z
    .array(
      z.object({
        value: z.string().min(1).max(40),
        label: z.string().min(1).max(120),
      }),
    )
    .min(2)
    .max(5),
  sections: z
    .array(
      z.object({
        heading: z.string().min(1).max(120),
        text: z.string().min(1).max(500),
      }),
    )
    .min(2)
    .max(6),
});

export type Slide = z.infer<typeof slideSchema>;
export type SlideDeck = z.infer<typeof slideDeckSchema>;
export type VideoOverview = z.infer<typeof videoOverviewSchema>;
export type Flashcards = z.infer<typeof flashcardsSchema>;
export type Quiz = z.infer<typeof quizSchema>;
export type Infographic = z.infer<typeof infographicSchema>;

export const audioOverviewSchema = z.object({
  title: z.string().min(1).max(140),
  lines: z
    .array(
      z.object({
        speaker: z.enum(["host", "expert"]),
        text: z.string().min(1).max(600),
      }),
    )
    .min(6)
    .max(22),
});

export type AudioOverviewData = z.infer<typeof audioOverviewSchema>;
