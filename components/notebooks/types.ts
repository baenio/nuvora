import type { GeneratedAudioScript } from "@/lib/audio-schema";
import type { MindMapData } from "@/lib/mindmap-schema";
import type { ChatCitation, ChatUiMessage } from "@/lib/types";
import type { StudioKind } from "@/zenstack/models";

export type WorkspaceSource = {
  id: string;
  title: string;
  kind: string;
  status: string;
  wordCount: number;
  errorMessage: string | null;
  content: string;
  fileName: string | null;
  originalUrl: string | null;
  createdAt: string;
  chunks: Array<{
    id: string;
    index: number;
    content: string;
    startOffset: number;
    endOffset: number;
    page: number | null;
  }>;
};

export type WorkspaceMessage = ChatUiMessage;

export type WorkspaceNote = {
  id: string;
  title: string;
  content: string;
  pinned: boolean;
  updatedAt: string;
};

export type WorkspaceOutput = {
  id: string;
  kind: StudioKind;
  title: string;
  content: string;
  updatedAt: string;
};

export type WorkspaceAudio = {
  id: string;
  title: string;
  status: string;
  error: string | null;
  script: GeneratedAudioScript | null;
  createdAt: string;
};

export type WorkspaceDiscovery = {
  id: string;
  title: string;
  url: string;
  reason: string;
  kind: string;
};

export type WorkspaceData = {
  notebooks: Array<{ id: string; title: string }>;
  notebook: {
    id: string;
    title: string;
    description: string | null;
    shareToken: string | null;
  };
  sources: WorkspaceSource[];
  messages: WorkspaceMessage[];
  notes: WorkspaceNote[];
  outputs: WorkspaceOutput[];
  audio: WorkspaceAudio[];
  mindMap: MindMapData | null;
  discoveries: WorkspaceDiscovery[];
};

export type CitationSource = ChatCitation;
