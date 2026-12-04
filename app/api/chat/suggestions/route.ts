import { generateSuggestions } from "@/lib/ai/suggestions";
import { touchSession } from "@/lib/auth/session";
import { chatSuggestionsSchema, firstZodError } from "@/lib/validation";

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
    return Response.json({ error: "UngÃ¼ltige Anfrage." }, { status: 400 });
  }

  const parsed = chatSuggestionsSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json({ error: firstZodError(parsed.error) }, { status: 400 });
  }

  const suggestions = await generateSuggestions(user, {
    notebookId: parsed.data.notebookId,
    answer: parsed.data.answer,
    messageId: parsed.data.messageId,
    model: parsed.data.model,
  });

  return Response.json({ suggestions });
}
