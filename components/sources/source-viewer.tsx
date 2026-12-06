"use client";

import { ExternalLink, Highlighter, MessageSquareQuote } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { WorkspaceSource } from "@/components/notebooks/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { truncate } from "@/lib/utils";

export const SOURCE_KIND_LABELS: Record<string, string> = {
  PDF: "PDF",
  DOCX: "DOCX",
  TXT: "Text",
  MARKDOWN: "Markdown",
  TEXT: "Text",
  URL: "Webseite",
  YOUTUBE: "YouTube",
  AUDIO: "Audio",
  NOTE: "Notiz",
};

export function SourceViewer({
  source,
  open,
  initialChunkId,
  onOpenChange,
  onAskAboutSelection,
}: {
  source: WorkspaceSource | null;
  open: boolean;
  initialChunkId?: string | null;
  onOpenChange: (open: boolean) => void;
  onAskAboutSelection?: (quote: string) => void;
}) {
  const [selection, setSelection] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const highlightRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open || !initialChunkId) {
      return;
    }
    const timer = window.setTimeout(() => {
      const element = highlightRef.current ?? document.getElementById(`chunk-${initialChunkId}`);
      element?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 200);
    return () => window.clearTimeout(timer);
  }, [open, initialChunkId]);

  useEffect(() => {
    if (!open) {
      setSelection("");
    }
  }, [open]);

  if (!source) {
    return null;
  }

  const chunks =
    source.chunks.length > 0
      ? source.chunks
      : [
          {
            id: "full",
            index: 0,
            content: source.content,
            startOffset: 0,
            endOffset: source.content.length,
            page: null,
          },
        ];

  function handleSelection() {
    const selected = window.getSelection()?.toString().trim() ?? "";
    setSelection(selected.length >= 8 ? truncate(selected, 1_200) : "");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[85dvh] max-w-6xl flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{SOURCE_KIND_LABELS[source.kind] ?? source.kind}</Badge>
            <span className="text-[11px] text-muted-foreground">
              {source.wordCount.toLocaleString("de-DE")} Wörter
            </span>
            {source.originalUrl ? (
              <a
                href={source.originalUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
              >
                <ExternalLink className="size-3" />
                Original öffnen
              </a>
            ) : null}
          </div>
          <DialogTitle className="pr-8 text-xl">{source.title}</DialogTitle>
          <DialogDescription className="line-clamp-2">
            {source.originalUrl || source.fileName || "Quelle im Notebook"}
          </DialogDescription>
        </DialogHeader>

        {selection ? (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-primary/5 px-6 py-2">
            <p className="line-clamp-1 flex-1 text-xs text-muted-foreground">
              <Highlighter className="mr-1.5 inline size-3.5 text-primary" />„
              {truncate(selection, 160)}“
            </p>
            <Button
              size="sm"
              className="shrink-0 gap-1.5"
              onClick={() => {
                onAskAboutSelection?.(selection);
                setSelection("");
              }}
            >
              <MessageSquareQuote className="size-3.5" />
              Im Chat fragen
            </Button>
          </div>
        ) : (
          <div className="shrink-0 border-b border-border bg-muted/40 px-6 py-1.5 text-[11px] text-muted-foreground">
            Text markieren, um eine Textstelle im Chat zu zitieren.
          </div>
        )}

        <ScrollArea className="min-h-0 flex-1">
          {/* biome-ignore lint/a11y/noStaticElementInteractions: Text selection is a pointer interaction. */}
          <div
            ref={containerRef}
            onMouseUp={handleSelection}
            className="px-6 py-5 text-[15px] leading-7"
          >
            {(() => {
              const fullContent =
                source.content || chunks.map((chunk) => chunk.content).join("\n\n");
              const selectedChunk = chunks.find((chunk) => chunk.id === initialChunkId);

              if (selectedChunk && fullContent.length > 0) {
                const start = Math.max(0, Math.min(selectedChunk.startOffset, fullContent.length));
                const end = Math.max(start, Math.min(selectedChunk.endOffset, fullContent.length));
                return (
                  <p className="whitespace-pre-wrap">
                    {fullContent.slice(0, start)}
                    <mark
                      ref={highlightRef}
                      className="scroll-mt-24 rounded bg-highlight/70 px-1 ring-1 ring-amber-400/40"
                    >
                      {fullContent.slice(start, end)}
                    </mark>
                    {fullContent.slice(end)}
                  </p>
                );
              }

              return <p className="whitespace-pre-wrap">{fullContent}</p>;
            })()}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
