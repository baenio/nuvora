import { notFound } from "next/navigation";
import { NotebookWorkspace } from "@/components/notebooks/notebook-workspace";
import type { WorkspaceData } from "@/components/notebooks/types";
import { storedAudioScriptSchema } from "@/lib/audio-schema";
import { requirePageUser } from "@/lib/auth/guards";
import { mindMapDataSchema } from "@/lib/mindmap-schema";
import { getNotebookDetail, listNotebooks } from "@/lib/notebooks";
import { idParamSchema } from "@/lib/validation";

export default async function NotebookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsedId = idParamSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const user = await requirePageUser();
  const [notebook, allNotebooks] = await Promise.all([
    getNotebookDetail(user, parsedId.data),
    listNotebooks(user),
  ]);

  if (!notebook) {
    notFound();
  }

  const mindMap = notebook.mindMap ? mindMapDataSchema.safeParse(notebook.mindMap.data) : null;

  const data: WorkspaceData = {
    notebooks: allNotebooks.map((entry) => ({ id: entry.id, title: entry.title })),
    notebook: {
      id: notebook.id,
      title: notebook.title,
      description: notebook.description,
      shareToken: notebook.shareToken,
    },
    sources: notebook.sources.map((source) => ({
      id: source.id,
      title: source.title,
      kind: source.kind,
      status: source.status,
      wordCount: source.wordCount,
      errorMessage: source.errorMessage,
      content: source.content,
      fileName: source.fileName,
      originalUrl: source.originalUrl,
      createdAt: source.createdAt.toISOString(),
      chunks: source.chunks.map((chunk) => ({
        id: chunk.id,
        index: chunk.index,
        content: chunk.content,
        startOffset: chunk.startOffset,
        endOffset: chunk.endOffset,
        page: chunk.page,
      })),
    })),
    messages: notebook.messages.map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content,
      suggestions: message.suggestions ?? [],
      createdAt: message.createdAt.toISOString(),
      citations: message.citations.map((citation) => ({
        marker: citation.marker,
        chunkId: citation.chunkId,
        sourceId: citation.sourceId,
        sourceTitle: citation.source.title,
        quote: citation.quote,
        page: citation.chunk.page,
      })),
    })),
    notes: notebook.notes.map((note) => ({
      id: note.id,
      title: note.title,
      content: note.content,
      pinned: note.pinned,
      updatedAt: note.updatedAt.toISOString(),
    })),
    outputs: notebook.outputs.map((output) => ({
      id: output.id,
      kind: output.kind,
      title: output.title,
      content: output.content,
      updatedAt: output.updatedAt.toISOString(),
    })),
    audio: notebook.audio.map((entry) => {
      const script = storedAudioScriptSchema.safeParse(entry.script);
      return {
        id: entry.id,
        title: entry.title,
        status: entry.status,
        error: entry.error,
        script: script.success ? script.data : null,
        createdAt: entry.createdAt.toISOString(),
      };
    }),
    mindMap: mindMap?.success ? mindMap.data : null,
    discoveries: notebook.discoveries.map((discovery) => ({
      id: discovery.id,
      title: discovery.title,
      url: discovery.url,
      reason: discovery.reason,
      kind: discovery.kind,
    })),
  };

  return <NotebookWorkspace data={data} />;
}
