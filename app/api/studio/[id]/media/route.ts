import { get } from "@vercel/blob";
import { touchSession } from "@/lib/auth/session";
import { getUserDb } from "@/lib/db";
import { idParamSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const user = await touchSession();
  if (!user) {
    return new Response("Nicht angemeldet.", { status: 401 });
  }

  const { id } = await params;
  const parsedId = idParamSchema.safeParse(id);
  if (!parsedId.success) {
    return new Response("Ungültige Ausgabe-ID.", { status: 400 });
  }

  const db = getUserDb(user);
  const artifact = await db.studioOutput.findFirst({
    where: { id: parsedId.data },
    select: { mediaUrl: true, mimeType: true },
  });

  if (!artifact?.mediaUrl) {
    return new Response("Mediendatei nicht verfügbar.", { status: 404 });
  }

  const blob = await get(artifact.mediaUrl, { access: "private" });
  if (!blob) {
    return new Response("Mediendatei nicht gefunden.", { status: 404 });
  }

  return new Response(blob.stream, {
    headers: {
      "Content-Type": artifact.mimeType ?? "audio/mpeg",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
