import { generateDiscoveries } from "@/lib/ai/discovery";
import { getCurrentUser } from "@/lib/auth/session";
import { discoveryGenerateSchema, firstZodError } from "@/lib/validation";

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

  const parsed = discoveryGenerateSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json({ error: firstZodError(parsed.error) }, { status: 400 });
  }

  try {
    const discoveries = await generateDiscoveries(user, parsed.data.notebookId);
    return Response.json({ discoveries });
  } catch {
    return Response.json({ error: `Entdeckungen konnten nicht geladen werden.` }, { status: 500 });
  }
}
