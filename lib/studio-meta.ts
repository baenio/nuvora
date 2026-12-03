import type { StudioKind } from "@/zenstack/models";

export const STUDIO_LABELS: Record<StudioKind, string> = {
  SUMMARY: "Kurzübersicht",
  STUDY_GUIDE: "Lernleitfaden",
  FAQ: "FAQ",
  TIMELINE: "Zeitstrahl",
  BRIEFING: "Briefing",
  TOC: "Inhaltsverzeichnis",
};

export const STUDIO_DESCRIPTIONS: Record<StudioKind, string> = {
  SUMMARY: "Die Kernaussagen des Notebooks in wenigen Absätzen.",
  STUDY_GUIDE: "Lernziele, Begriffe, Fragen und eine Lernreihenfolge.",
  FAQ: "Häufige Fragen mit quellenbasierten Antworten.",
  TIMELINE: "Ereignisse und Entwicklungen chronologisch sortiert.",
  BRIEFING: "Ein kompaktes Briefing für den schnellen Einstieg.",
  TOC: "Die Quellen thematisch gruppiert als Inhaltsverzeichnis.",
};

export const STUDIO_ORDER: StudioKind[] = [
  "SUMMARY",
  "STUDY_GUIDE",
  "FAQ",
  "TIMELINE",
  "BRIEFING",
  "TOC",
];
