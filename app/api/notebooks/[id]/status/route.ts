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
    return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  }

  const { id } = await params;
  const parsedId = idParamSchema.safeParse(id);
  if (!parsedId.success) {
    return Response.json({ error: "Ungültige Notebook-ID." }, { status: 400 });
  }

  const db = getUserDb(user);
  const [sources, artifacts] = await Promise.all([
    db.source.findMany({
      where: { notebookId: parsedId.data },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        title: true,
        status: true,
        wordCount: true,
        errorMessage: true,
      },
    }),
    db.studioOutput.findMany({
      where: { notebookId: parsedId.data },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        kind: true,
        status: true,
        error: true,
      },
    }),
  ]);

  if (sources.length === 0 && artifacts.length === 0) {
    const notebook = await db.notebook.findFirst({
      where: { id: parsedId.data },
      select: { id: true },
    });
    if (!notebook) {
      return Response.json({ error: "Notebook nicht gefunden." }, { status: 404 });
    }
  }

  return Response.json({ sources, artifacts });
}
