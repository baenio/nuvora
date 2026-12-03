import { get } from "@vercel/blob";
import { storedAudioScriptSchema } from "@/lib/audio-schema";
import { getCurrentUser } from "@/lib/auth/session";
import { getUserDb } from "@/lib/db";
import { idParamSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; line: string }> },
): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) {
    return new Response("Nicht angemeldet.", { status: 401 });
  }

  const { id, line } = await params;
  const parsedId = idParamSchema.safeParse(id);
  if (!parsedId.success) {
    return new Response("Ungültige Audio-ID.", { status: 400 });
  }

  const isFull = line === "full";
  const lineIndex = Number.parseInt(line, 10);

  if (!isFull && (!Number.isInteger(lineIndex) || lineIndex < 0)) {
    return new Response("Ungültige Zeile.", { status: 400 });
  }

  const db = getUserDb(user);
  const audio = await db.audioOverview.findFirst({ where: { id: parsedId.data } });
  if (!audio) {
    return new Response("Audio-Übersicht nicht gefunden.", { status: 404 });
  }

  const parsed = storedAudioScriptSchema.safeParse(audio.script);
  if (!parsed.success) {
    return new Response("Skript nicht verfügbar.", { status: 404 });
  }

  const audioUrl = isFull ? parsed.data.audioUrl : parsed.data.lines[lineIndex]?.audioUrl;
  if (!audioUrl) {
    return new Response("Audiodatei nicht verfügbar.", { status: 404 });
  }

  const blob = await get(audioUrl, { access: "private" });
  if (!blob) {
    return new Response("Audiodatei nicht gefunden.", { status: 404 });
  }

  return new Response(blob.stream, {
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
