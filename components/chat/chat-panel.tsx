"use client";

import { LoaderCircle, MessagesSquare, Send, Sparkles, Square } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { MessageList } from "@/components/chat/message-list";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { chatStreamEventSchema, suggestionsResponseSchema } from "@/lib/chat-events";
import type { ChatCitation, ChatUiMessage } from "@/lib/types";

const STARTERS = [
  "Fasse die wichtigsten Aussagen der Quellen zusammen.",
  "Welche Widersprüche oder offenen Fragen gibt es?",
  "Erstelle fünf Prüfungsfragen mit kurzen Antworten.",
];

export function ChatPanel({
  notebookId,
  initialMessages,
  selectedSourceIds,
  composer,
  onComposerChange,
  onCitationClick,
}: {
  notebookId: string;
  initialMessages: ChatUiMessage[];
  selectedSourceIds: string[];
  composer: string;
  onComposerChange: (value: string) => void;
  onCitationClick: (citation: ChatCitation) => void;
}) {
  const [messages, setMessages] = useState<ChatUiMessage[]>(initialMessages);
  const [isStreaming, setIsStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const loadSuggestions = useCallback(
    async (answer: string, messageId: string) => {
      try {
        const response = await fetch("/api/chat/suggestions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            notebookId,
            answer,
            messageId,
            sourceIds: selectedSourceIds,
          }),
        });
        if (!response.ok) {
          return;
        }
        const data: unknown = await response.json();
        const parsed = suggestionsResponseSchema.safeParse(data);
        if (!parsed.success) {
          return;
        }
        setMessages((previous) =>
          previous.map((message) =>
            message.id === messageId
              ? { ...message, suggestions: parsed.data.suggestions }
              : message,
          ),
        );
      } catch {
        // Suggestions are optional.
      }
    },
    [notebookId, selectedSourceIds],
  );

  const send = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (text.length === 0 || isStreaming) {
        return;
      }

      onComposerChange("");
      const userMessage: ChatUiMessage = {
        id: `user-${crypto.randomUUID()}`,
        role: "USER",
        content: text,
        citations: [],
        suggestions: [],
        createdAt: new Date().toISOString(),
      };
      const pendingId = `pending-${crypto.randomUUID()}`;
      const pendingMessage: ChatUiMessage = {
        id: pendingId,
        role: "ASSISTANT",
        content: "",
        citations: [],
        suggestions: [],
        createdAt: new Date().toISOString(),
      };

      setMessages((previous) => [...previous, userMessage, pendingMessage]);
      setIsStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;
      let currentId = pendingId;

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            notebookId,
            message: text,
            sourceIds: selectedSourceIds,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          let message = "Die Anfrage ist fehlgeschlagen.";
          try {
            const data: unknown = await response.json();
            if (
              data &&
              typeof data === "object" &&
              "error" in data &&
              typeof data.error === "string"
            ) {
              message = data.error;
            }
          } catch {
            // Keep the generic message.
          }
          throw new Error(message);
        }

        const reader = response.body?.getReader();
        if (!reader) {
          throw new Error("Der Antwortstream ist nicht verfügbar.");
        }

        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            break;
          }

          buffer += decoder.decode(value, { stream: true });
          let boundary = buffer.indexOf("\n\n");

          while (boundary >= 0) {
            const block = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);

            const dataLines = block
              .split("\n")
              .filter((line) => line.startsWith("data:"))
              .map((line) => line.slice(5).trim());

            if (dataLines.length > 0) {
              try {
                const parsed = chatStreamEventSchema.safeParse(JSON.parse(dataLines.join("\n")));

                if (parsed.success) {
                  const event = parsed.data;

                  if (event.type === "meta") {
                    currentId = event.messageId;
                    setMessages((previous) =>
                      previous.map((message) =>
                        message.id === pendingId
                          ? {
                              ...message,
                              id: event.messageId,
                              citations: event.citations,
                            }
                          : message,
                      ),
                    );
                  } else if (event.type === "delta") {
                    setMessages((previous) =>
                      previous.map((message) =>
                        message.id === currentId
                          ? { ...message, content: message.content + event.text }
                          : message,
                      ),
                    );
                  } else if (event.type === "done") {
                    currentId = event.messageId;
                    setMessages((previous) =>
                      previous.map((message) =>
                        message.id === event.messageId ||
                        message.id === pendingId ||
                        message.id === currentId
                          ? {
                              ...message,
                              id: event.messageId,
                              content: event.content,
                            }
                          : message,
                      ),
                    );
                    void loadSuggestions(event.content, event.messageId);
                  } else if (event.type === "error") {
                    throw new Error(event.message);
                  }
                }
              } catch (error) {
                if (error instanceof Error && error.message !== "Leere Antwort der KI.") {
                  throw error;
                }
              }
            }

            boundary = buffer.indexOf("\n\n");
          }
        }
      } catch (error) {
        if (controller.signal.aborted) {
          setMessages((previous) =>
            previous.filter(
              (message) => message.id !== currentId || message.content.trim().length > 0,
            ),
          );
        } else {
          const message =
            error instanceof Error ? error.message : "Die Antwort konnte nicht erzeugt werden.";
          setMessages((previous) =>
            previous.map((entry) =>
              entry.id === currentId
                ? {
                    ...entry,
                    content: `**Fehler:** ${message}`,
                  }
                : entry,
            ),
          );
          toast.error(message);
        }
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
      }
    },
    [isStreaming, loadSuggestions, notebookId, onComposerChange, selectedSourceIds],
  );

  return (
    <section className="flex min-h-0 flex-1 flex-col bg-background">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-border/70 px-4">
        <div className="flex items-center gap-2">
          <MessagesSquare className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">Chat</h2>
        </div>
        <span className="text-[11px] text-muted-foreground">
          {selectedSourceIds.length > 0
            ? `${selectedSourceIds.length} ${selectedSourceIds.length === 1 ? "Quelle" : "Quellen"} ausgewählt`
            : "Keine Quelle ausgewählt"}
        </span>
      </header>

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        {messages.length === 0 ? (
          <EmptyChat onPick={send} />
        ) : (
          <MessageList
            messages={messages}
            isStreaming={isStreaming}
            onCitationClick={onCitationClick}
            onSuggestionClick={send}
          />
        )}
      </div>

      <div className="shrink-0 border-t border-border/70 bg-background/95 px-3 py-3 sm:px-4">
        {selectedSourceIds.length === 0 ? (
          <p className="mb-2 rounded-lg bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-800 dark:text-amber-200">
            Wähle links mindestens eine Quelle aus, damit Antworten belegt werden können.
          </p>
        ) : null}

        <div className="relative rounded-2xl border border-border bg-card p-2 shadow-sm transition-shadow focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/25">
          <Textarea
            id="chat-composer"
            value={composer}
            onChange={(event) => onComposerChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send(composer);
              }
            }}
            placeholder="Frage zu deinen Quellen …"
            className="max-h-40 min-h-14 resize-none border-0 bg-transparent px-2 py-1.5 shadow-none focus-visible:ring-0"
            rows={2}
            disabled={isStreaming}
          />
          <div className="flex items-center justify-between gap-2 px-1 pb-0.5 pt-1">
            <span className="text-[10px] text-muted-foreground">
              Enter senden · Shift+Enter für eine neue Zeile
            </span>
            {isStreaming ? (
              <Button
                type="button"
                size="icon-sm"
                variant="secondary"
                aria-label="Antwort stoppen"
                onClick={() => abortRef.current?.abort()}
              >
                <Square className="size-3.5" />
              </Button>
            ) : (
              <Button
                type="button"
                size="icon-sm"
                aria-label="Frage senden"
                onClick={() => void send(composer)}
                disabled={composer.trim().length === 0}
              >
                <Send className="size-4" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function EmptyChat({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-10 text-center">
      <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Sparkles className="size-6" />
      </span>
      <h2 className="font-serif text-2xl tracking-tight">Frag deine Quellen</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        NotebookLM antwortet nur auf Grundlage der ausgewählten Quellen und verlinkt jede Aussage
        mit der passenden Textstelle.
      </p>
      <div className="mt-5 flex w-full flex-col gap-2">
        {STARTERS.map((starter) => (
          <button
            key={starter}
            type="button"
            onClick={() => onPick(starter)}
            className="flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left text-sm transition-colors hover:border-primary/30 hover:bg-secondary"
          >
            <LoaderCircle className="size-3.5 shrink-0 text-primary" />
            {starter}
          </button>
        ))}
      </div>
    </div>
  );
}
