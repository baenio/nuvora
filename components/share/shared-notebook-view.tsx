"use client";

import { Eye, FileText, Lock, NotebookText, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { WorkspaceSource } from "@/components/notebooks/types";
import { CopySharedButton } from "@/components/share/copy-shared-button";
import { Logo } from "@/components/shell/logo";
import { SOURCE_KIND_LABELS, SourceViewer } from "@/components/sources/source-viewer";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Badge } from "@/components/ui/badge";

export function SharedNotebookView({
  notebook,
  sources,
  outputs,
  shareToken,
}: {
  notebook: { title: string; description: string | null };
  sources: WorkspaceSource[];
  outputs: Array<{
    id: string;
    kind: string;
    title: string;
    content: string;
    updatedAt: string;
  }>;
  shareToken: string;
}) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerSource, setViewerSource] = useState<WorkspaceSource | null>(null);

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-20 border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
          <Link href="/">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <div className="hidden sm:block">
              <Badge variant="outline" className="gap-1">
                <Eye className="size-3" />
                Schreibgeschützt
              </Badge>
            </div>
            <ThemeSwitcher />
            <CopySharedButton shareToken={shareToken} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
        <div className="flex items-start gap-3">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/8 text-primary">
            <NotebookText className="size-5" />
          </span>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              Geteiltes Notebook
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
              {notebook.title}
            </h1>
            {notebook.description ? (
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                {notebook.description}
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
          <aside className="rounded-2xl border border-border bg-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Quellen</h2>
              <Badge variant="secondary">{sources.length}</Badge>
            </div>
            <div className="flex flex-col gap-2">
              {sources.map((source) => (
                <button
                  key={source.id}
                  type="button"
                  onClick={() => {
                    setViewerSource(source);
                    setViewerOpen(true);
                  }}
                  className="flex items-start gap-2 rounded-xl border border-border/70 p-2.5 text-left transition-colors hover:border-primary/30 hover:bg-secondary/50"
                >
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground">
                    <FileText className="size-3.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[11px] text-muted-foreground">
                      {SOURCE_KIND_LABELS[source.kind] ?? source.kind}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-[13px] font-medium leading-snug">
                      {source.title}
                    </span>
                    <span className="mt-0.5 block text-[10px] text-muted-foreground">
                      {source.wordCount.toLocaleString("de-DE")} Wörter
                    </span>
                  </span>
                </button>
              ))}
              {sources.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
                  Dieses Notebook enthält noch keine Quellen.
                </p>
              ) : null}
            </div>
          </aside>

          <div className="flex flex-col gap-5">
            {outputs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-8 text-center">
                <Sparkles className="mx-auto mb-2 size-6 text-muted-foreground" />
                <p className="text-sm font-medium">Noch keine Zusammenfassung</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Die Besitzerin oder der Besitzer hat noch keine Studio-Ausgabe geteilt.
                </p>
              </div>
            ) : null}

            {outputs.map((output) => (
              <article
                key={output.id}
                className="rounded-2xl border border-border bg-card p-5 paper-shadow"
              >
                <div className="mb-3 flex items-center gap-2">
                  <Badge variant="secondary">{output.title}</Badge>
                  <span className="text-[10px] text-muted-foreground">Studio-Ausgabe</span>
                </div>
                <div className="chat-prose">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{output.content}</ReactMarkdown>
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="mt-10 flex items-center justify-center gap-2 text-[11px] text-muted-foreground">
          <Lock className="size-3.5" />
          Dieser Link ist schreibgeschützt. Es werden keine Kontodaten benötigt.
        </div>
      </main>

      <SourceViewer
        source={viewerSource}
        open={viewerOpen}
        initialChunkId={null}
        onOpenChange={setViewerOpen}
      />
    </div>
  );
}
