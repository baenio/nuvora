import type { StudioKind } from "@/zenstack/models";

export type ChatCitation = {
  marker: number;
  chunkId: string;
  sourceId: string;
  sourceTitle: string;
  quote: string;
  page: number | null;
};

export type ChatStreamEvent =
  | { type: "meta"; messageId: string; citations: ChatCitation[] }
  | { type: "delta"; text: string }
  | { type: "done"; messageId: string; content: string }
  | { type: "error"; message: string };

export type ChatUiMessage = {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  citations: ChatCitation[];
  suggestions: string[];
  createdAt: string;
};

export type SourceSummary = {
  id: string;
  title: string;
  kind: string;
  status: string;
  wordCount: number;
  errorMessage: string | null;
  createdAt: string;
  selected: boolean;
};

export type StudioOutputSummary = {
  id: string;
  kind: StudioKind;
  title: string;
  content: string;
  updatedAt: string;
};

export type AudioLine = {
  speaker: "host" | "expert";
  text: string;
  audioUrl?: string;
};

export type AudioScript = {
  title: string;
  lines: AudioLine[];
};

export type ActionResult = { ok: true } | { ok: false; error: string };
export type CreateNotebookResult = { ok: true; id: string } | { ok: false; error: string };
export type ShareLinkResult = { ok: true; token: string } | { ok: false; error: string };
export type CreateNoteResult = { ok: true; id: string } | { ok: false; error: string };
