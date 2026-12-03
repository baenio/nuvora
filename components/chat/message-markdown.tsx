"use client";

import { useMemo } from "react";
import ReactMarkdown, { type Components, defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";
import { CitationChip } from "@/components/chat/citation-chip";
import type { ChatCitation } from "@/lib/types";

function linkCitations(content: string): string {
  return content.replace(/\[(\d{1,3})\]/g, (_match, marker: string) => {
    return `[${marker}](cite:${marker})`;
  });
}

export function MessageMarkdown({
  content,
  citations,
  onCitationClick,
}: {
  content: string;
  citations: ChatCitation[];
  onCitationClick?: (citation: ChatCitation) => void;
}) {
  const prepared = useMemo(() => linkCitations(content), [content]);
  const citationByMarker = useMemo(
    () => new Map(citations.map((citation) => [citation.marker, citation])),
    [citations],
  );

  const components: Components = {
    a({ href, children }) {
      if (href?.startsWith("cite:")) {
        const marker = Number.parseInt(href.slice(5), 10);
        return (
          <CitationChip
            marker={marker}
            citation={citationByMarker.get(marker)}
            onOpen={onCitationClick}
          />
        );
      }
      return (
        <a href={href} target="_blank" rel="noreferrer noopener">
          {children}
        </a>
      );
    },
  };

  return (
    <div className="chat-prose text-foreground">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={components}
        urlTransform={(url) => (url.startsWith("cite:") ? url : defaultUrlTransform(url))}
      >
        {prepared}
      </ReactMarkdown>
    </div>
  );
}
