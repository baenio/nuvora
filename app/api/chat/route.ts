import { randomUUID } from "node:crypto";
import type { ModelMessage } from "ai";
import { buildChatSystemPrompt, formatContextChunks } from "@/lib/ai/prompts";
import { getModelById, isAbortError, streamTextWithModel } from "@/lib/ai/provider";
import { touchSession } from "@/lib/auth/session";
import { uniqueCitedMarkers } from "@/lib/citations";
import { getUserDb } from "@/lib/db";
import { resolveModel } from "@/lib/models";
import { retrieveChunks } from "@/lib/retrieval";
import type { ChatCitation, ChatStreamEvent } from "@/lib/types";
import { getErrorMessage } from "@/lib/utils";
import { chatRequestSchema, firstZodError } from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 60;

function sse(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function POST(request: Request): Promise<Response> {
  const user = await touchSession();
  if (!user) {
    return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }

  const parsed = chatRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json({ error: firstZodError(parsed.error) }, { status: 400 });
  }

  const { notebookId, message, sourceIds } = parsed.data;
  const chatModel = resolveModel("chat", parsed.data.model);
  const db = getUserDb(user);

  const notebook = await db.notebook.findFirst({
    where: { id: notebookId },
    select: { id: true, title: true },
  });

  if (!notebook) {
    return Response.json({ error: "Notebook nicht gefunden." }, { status: 404 });
  }

  const history = await db.chatMessage.findMany({
    where: { notebookId },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  await db.chatMessage.create({
    data: {
      notebookId,
      role: "USER",
      content: message,
      sourceIds,
      suggestions: [],
    },
  });

  const retrieved = await retrieveChunks(db, {
    notebookId,
    query: message,
    sourceIds,
  });

  const citations: ChatCitation[] = retrieved.map((chunk) => ({
    marker: chunk.marker,
    chunkId: chunk.chunkId,
    sourceId: chunk.sourceId,
    sourceTitle: chunk.sourceTitle,
    quote: chunk.quote,
    page: chunk.page,
  }));

  const system = buildChatSystemPrompt(formatContextChunks(retrieved), retrieved.length > 0);
  const modelMessages: ModelMessage[] = history
    .slice()
    .reverse()
    .map((entry) => ({
      role: entry.role === "USER" ? "user" : "assistant",
      content: entry.content,
    }));

  modelMessages.push({ role: "user", content: message });

  const assistantId = randomUUID();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const send = (event: string, data: ChatStreamEvent) => {
        if (closed) {
          return;
        }
        try {
          controller.enqueue(sse(event, data));
        } catch {
          closed = true;
        }
      };

      send("meta", {
        type: "meta",
        messageId: assistantId,
        citations,
      });

      let fullText = "";

      try {
        for await (const delta of streamTextWithModel(getModelById(chatModel), {
          system,
          messages: modelMessages,
          maxOutputTokens: 4_500,
          abortSignal: request.signal,
        })) {
          fullText += delta;
          send("delta", { type: "delta", text: delta });
        }

        if (fullText.trim().length === 0) {
          throw new Error("Leere Antwort der KI.");
        }

        await db.chatMessage.create({
          data: {
            id: assistantId,
            notebookId,
            role: "ASSISTANT",
            content: fullText,
            sourceIds,
            suggestions: [],
          },
        });

        const cited = uniqueCitedMarkers(fullText);
        const citationByMarker = new Map(retrieved.map((chunk) => [chunk.marker, chunk]));
        const rows = cited
          .map((marker) => {
            const chunk = citationByMarker.get(marker);
            if (!chunk) {
              return null;
            }
            return {
              messageId: assistantId,
              chunkId: chunk.chunkId,
              sourceId: chunk.sourceId,
              marker,
              quote: chunk.quote,
            };
          })
          .filter((row): row is NonNullable<typeof row> => row !== null);

        if (rows.length > 0) {
          try {
            await db.citation.createMany({ data: rows });
          } catch (error) {
            console.error("Citations could not be saved", getErrorMessage(error));
          }
        }

        send("done", {
          type: "done",
          messageId: assistantId,
          content: fullText,
        });
      } catch (error) {
        if (!isAbortError(error)) {
          console.error("Chat generation failed", getErrorMessage(error));
          send("error", {
            type: "error",
            message: "Die Antwort konnte nicht erzeugt werden. Bitte versuche es erneut.",
          });
        }
      } finally {
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            // The client may already have disconnected.
          }
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
