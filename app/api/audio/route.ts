import { generateAudioOverview } from "@/lib/ai/audio";
import { getCurrentUser } from "@/lib/auth/session";
import { audioGenerateSchema, firstZodError } from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }

  const parsed = audioGenerateSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json({ error: firstZodError(parsed.error) }, { status: 400 });
  }

  try {
    const audio = await generateAudioOverview(user, parsed.data.notebookId);
    return Response.json({ audio });
  } catch {
    return Response.json(
      { error: `Die Audio-Übersicht konnte nicht erstellt werden.` },
      { status: 500 },
    );
  }
}
