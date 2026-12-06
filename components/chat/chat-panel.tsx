"use client";

import { ArrowUpRight, Send, Sparkles, Square } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { MessageList } from "@/components/chat/message-list";
import { ModelPicker } from "@/components/model-picker";
import { useModelSettings } from "@/components/model-settings-provider";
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
  const { settings: modelSettings, setModel } = useModelSettings();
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
            model: modelSettings.chat,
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
    [modelSettings.chat, notebookId, selectedSourceIds],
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
            model: modelSettings.chat,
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
    [
      isStreaming,
      loadSuggestions,
      modelSettings.chat,
      notebookId,
      onComposerChange,
      selectedSourceIds,
    ],
  );

  return (
    <section className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-background">
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-4 pb-36 pt-6 sm:px-6">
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

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-background via-background/90 to-transparent px-3 pb-3 pt-10 sm:px-6">
        {selectedSourceIds.length === 0 ? (
          <p className="mb-1.5 text-center text-[11px] text-muted-foreground">
            Wähle links mindestens eine Quelle aus, damit Antworten belegt werden können.
          </p>
        ) : null}

        <div className="pointer-events-auto mx-auto flex max-w-3xl flex-col rounded-2xl border border-border/80 bg-card/95 p-1.5 shadow-xl backdrop-blur">
          <div className="flex items-end gap-1.5 pl-2">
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
              className="max-h-40 min-h-[76px] flex-1 resize-none border-0 bg-transparent px-0 py-2 text-sm shadow-none focus-visible:ring-0"
              rows={3}
              disabled={isStreaming}
            />
            {isStreaming ? (
              <Button
                type="button"
                size="icon"
                variant="secondary"
                className="size-9 shrink-0 rounded-full"
                aria-label="Antwort stoppen"
                onClick={() => abortRef.current?.abort()}
              >
                <Square className="size-3.5" />
              </Button>
            ) : (
              <Button
                type="button"
                size="icon"
                className="size-9 shrink-0 rounded-full"
                aria-label="Frage senden"
                onClick={() => void send(composer)}
                disabled={composer.trim().length === 0}
              >
                <Send className="size-4" />
              </Button>
            )}
          </div>
          <div className="flex items-end justify-between gap-2 border-t border-border/50 px-1 pt-1">
            <ModelPicker
              task="chat"
              value={modelSettings.chat}
              onChange={(value) => setModel("chat", value)}
              label="Chat-Modell"
              compact
              className="max-w-[190px]"
            />
            <span className="pb-1 text-[10px] text-muted-foreground">
              Antworten nur aus ausgewählten Quellen
            </span>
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
      <h2 className="text-2xl font-semibold tracking-[-0.02em]">Frag deine Quellen</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Nuvora antwortet nur auf Grundlage der ausgewählten Quellen und verlinkt jede Aussage mit
        der passenden Textstelle.
      </p>
      <div className="mt-5 flex w-full flex-col gap-2">
        {STARTERS.map((starter) => (
          <button
            key={starter}
            type="button"
            onClick={() => onPick(starter)}
            className="flex items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
          >
            <ArrowUpRight className="size-3.5 shrink-0" />
            {starter}
          </button>
        ))}
      </div>
    </div>
  );
}
