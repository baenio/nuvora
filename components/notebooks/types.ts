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

export type WorkspaceArtifact = {
  id: string;
  kind: StudioKind;
  status: string;
  title: string;
  content: string;
  data: string | null;
  mediaUrl: string | null;
  mimeType: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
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
  artifacts: WorkspaceArtifact[];
};

export type CitationSource = ChatCitation;
