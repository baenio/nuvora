"use client";

import { Check, Copy, Sparkles, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MessageMarkdown } from "@/components/chat/message-markdown";
import { Button } from "@/components/ui/button";
import type { ChatCitation, ChatUiMessage } from "@/lib/types";

function formatTime(value: string): string {
  return new Intl.DateTimeFormat("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function MessageList({
  messages,
  isStreaming,
  onCitationClick,
  onSuggestionClick,
}: {
  messages: ChatUiMessage[];
  isStreaming: boolean;
  onCitationClick: (citation: ChatCitation) => void;
  onSuggestionClick: (suggestion: string) => void;
}) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages, isStreaming]);

  return (
    <div className="flex flex-col gap-6">
      {messages.map((message) => (
        <MessageBubble
          key={message.id}
          message={message}
          isStreaming={isStreaming}
          onCitationClick={onCitationClick}
          onSuggestionClick={onSuggestionClick}
        />
      ))}
      <div ref={endRef} />
    </div>
  );
}

function MessageBubble({
  message,
  isStreaming,
  onCitationClick,
  onSuggestionClick,
}: {
  message: ChatUiMessage;
  isStreaming: boolean;
  onCitationClick: (citation: ChatCitation) => void;
  onSuggestionClick: (suggestion: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "USER";
  const isPending = !isUser && message.content.length === 0 && isStreaming;

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard access can be blocked by the browser.
    }
  }

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="flex max-w-[85%] items-end gap-2.5">
          <div className="rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm leading-relaxed text-primary-foreground shadow-sm">
            <p className="whitespace-pre-wrap">{message.content}</p>
          </div>
          <span className="mb-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <UserRound className="size-3.5" />
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-2.5">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Sparkles className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-2 text-[11px] text-muted-foreground">
          <span className="font-semibold text-foreground">NotebookLM</span>
          <span>{formatTime(message.createdAt)}</span>
          {message.citations.length > 0 ? (
            <span className="rounded-full bg-primary/8 px-1.5 py-0.5 text-[10px] font-medium text-primary">
              quellenbasiert
            </span>
          ) : null}
        </div>

        {isPending ? (
          <div className="flex items-center gap-1.5 py-1">
            <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.2s]" />
            <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.1s]" />
            <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground" />
            <span className="ml-1 text-xs text-muted-foreground">durchsucht deine Quellen …</span>
          </div>
        ) : (
          <MessageMarkdown
            content={message.content}
            citations={message.citations}
            onCitationClick={onCitationClick}
          />
        )}

        {message.suggestions.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {message.suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => onSuggestionClick(suggestion)}
                className="rounded-full border border-border bg-card px-3 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:border-primary/30 hover:bg-secondary hover:text-foreground"
              >
                {suggestion}
              </button>
            ))}
          </div>
        ) : null}

        {message.content.length > 0 ? (
          <div className="mt-2 flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={copy}
              aria-label="Antwort kopieren"
              className="size-7 text-muted-foreground"
            >
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
