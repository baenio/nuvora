import { generateMindMap } from "@/lib/ai/mindmap";
import { getCurrentUser } from "@/lib/auth/session";
import { firstZodError, mindMapGenerateSchema } from "@/lib/validation";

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

  const parsed = mindMapGenerateSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json({ error: firstZodError(parsed.error) }, { status: 400 });
  }

  try {
    const data = await generateMindMap(user, parsed.data.notebookId);
    return Response.json({ data });
  } catch {
    return Response.json({ error: `Die Mindmap konnte nicht erstellt werden.` }, { status: 500 });
  }
}
