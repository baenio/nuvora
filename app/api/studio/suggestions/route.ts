import { generateArtifactSuggestions } from "@/lib/ai/artifact-suggestions";
import { touchSession } from "@/lib/auth/session";
import { resolveModel } from "@/lib/models";
import { artifactSuggestionsSchema, firstZodError } from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 30;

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

  const parsed = artifactSuggestionsSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json({ error: firstZodError(parsed.error) }, { status: 400 });
  }

  try {
    const suggestions = await generateArtifactSuggestions(user, {
      notebookId: parsed.data.notebookId,
      kind: parsed.data.kind,
      sourceIds: parsed.data.sourceIds,
      noteIds: parsed.data.noteIds,
      model: resolveModel("studio", parsed.data.model),
    });
    return Response.json({ suggestions });
  } catch {
    return Response.json({ error: "Vorschläge konnten nicht erstellt werden." }, { status: 500 });
  }
}
