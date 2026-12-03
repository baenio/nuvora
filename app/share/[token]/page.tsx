import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SharedNotebookView } from "@/components/share/shared-notebook-view";
import { getSharedNotebook } from "@/lib/notebooks";
import { shareTokenSchema } from "@/lib/validation";

export const metadata: Metadata = {
  title: "Geteiltes Notebook",
};

export default async function SharedNotebookPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const parsed = shareTokenSchema.safeParse(token);

  if (!parsed.success) {
    notFound();
  }

  const notebook = await getSharedNotebook(parsed.data);
  if (!notebook) {
    notFound();
  }

  return (
    <SharedNotebookView
      shareToken={parsed.data}
      notebook={{
        title: notebook.title,
        description: notebook.description,
      }}
      sources={notebook.sources.map((source) => ({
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
      }))}
      outputs={notebook.outputs.map((output) => ({
        id: output.id,
        kind: output.kind,
        title: output.title,
        content: output.content,
        updatedAt: output.updatedAt.toISOString(),
      }))}
    />
  );
}
