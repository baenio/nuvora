import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { maybeGenerateAutoSummary } from "@/lib/ai/studio";
import { getCurrentUser } from "@/lib/auth/session";
import { getUserDb } from "@/lib/db";
import { ingestSource } from "@/lib/ingestion/pipeline";
import { idParamSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  }

  const { id } = await params;
  const parsedId = idParamSchema.safeParse(id);
  if (!parsedId.success) {
    return Response.json({ error: "Ungültige Quellen-ID." }, { status: 400 });
  }

  const db = getUserDb(user);
  const source = await db.source.findFirst({ where: { id: parsedId.data } });

  if (!source) {
    return Response.json({ error: "Quelle nicht gefunden." }, { status: 404 });
  }

  await db.source.update({
    where: { id: parsedId.data },
    data: { status: "PENDING", errorMessage: null },
  });

  after(async () => {
    try {
      await ingestSource({
        sourceId: source.id,
        userId: user.id,
        userKind: user.kind,
        fileName: source.fileName ?? undefined,
        mimeType: source.mimeType ?? undefined,
      });
      await maybeGenerateAutoSummary(user, source.notebookId);
    } catch (error) {
      console.error("Retry ingestion failed", error);
    }
  });

  revalidatePath(`/notebooks/${source.notebookId}`);
  return Response.json({ ok: true });
}
