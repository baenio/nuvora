import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NotebookWorkspace } from "@/components/notebooks/notebook-workspace";
import type { WorkspaceData } from "@/components/notebooks/types";
import { requirePageUser } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/auth/session";
import { getUserDb } from "@/lib/db";
import { getNotebookDetail, listNotebooks } from "@/lib/notebooks";
import { idParamSchema } from "@/lib/validation";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const parsedId = idParamSchema.safeParse(id);
  if (!parsedId.success) {
    return { title: "Notebook" };
  }
  const user = await getCurrentUser();
  if (!user) {
    return { title: "Notebook" };
  }
  const notebook = await getUserDb(user).notebook.findFirst({
    where: { id: parsedId.data },
    select: { title: true },
  });
  return { title: notebook?.title ?? "Notebook" };
}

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
    artifacts: notebook.outputs.map((output) => ({
      id: output.id,
      kind: output.kind,
      status: output.status,
      title: output.title,
      content: output.content,
      data: output.data,
      mediaUrl: output.mediaUrl,
      mimeType: output.mimeType,
      error: output.error,
      createdAt: output.createdAt.toISOString(),
      updatedAt: output.updatedAt.toISOString(),
    })),
  };

  return <NotebookWorkspace data={data} />;
}
