"use client";

import { FileText } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ChatCitation } from "@/lib/types";
import { truncate } from "@/lib/utils";

export function CitationChip({
  marker,
  citation,
  onOpen,
}: {
  marker: number;
  citation?: ChatCitation;
  onOpen?: (citation: ChatCitation) => void;
}) {
  if (!citation) {
    return <span className="citation-mark">{marker}</span>;
  }

  return (
    <Tooltip delayDuration={150}>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="citation-mark"
          onClick={() => onOpen?.(citation)}
          aria-label={`Zitat ${marker}: ${citation.sourceTitle}`}
        >
          {marker}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-sm p-3">
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-primary">
          <FileText className="size-3" />
          {citation.sourceTitle}
          {citation.page ? ` · Seite ${citation.page}` : ""}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {truncate(citation.quote, 260)}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
