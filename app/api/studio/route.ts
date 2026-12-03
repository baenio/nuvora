import { generateStudioOutput } from "@/lib/ai/studio";
import { getCurrentUser } from "@/lib/auth/session";
import { firstZodError, studioGenerateSchema } from "@/lib/validation";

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

  const parsed = studioGenerateSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json({ error: firstZodError(parsed.error) }, { status: 400 });
  }

  try {
    const output = await generateStudioOutput(user, parsed.data.notebookId, parsed.data.kind);
    return Response.json({ output });
  } catch {
    return Response.json(
      { error: `Die Studio-Ausgabe konnte nicht erstellt werden.` },
      { status: 500 },
    );
  }
}
