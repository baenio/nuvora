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
  let [sources, artifacts] = await Promise.all([
    db.source.findMany({
      where: { notebookId: parsedId.data },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        title: true,
        status: true,
        wordCount: true,
        errorMessage: true,
        updatedAt: true,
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
        updatedAt: true,
      },
    }),
  ]);

  const staleBefore = Date.now() - 90_000;
  const staleSources = sources.filter(
    (source) =>
      (source.status === "PENDING" || source.status === "PROCESSING") &&
      source.updatedAt.getTime() < staleBefore,
  );
  const staleArtifacts = artifacts.filter(
    (artifact) =>
      (artifact.status === "PENDING" || artifact.status === "GENERATING") &&
      artifact.updatedAt.getTime() < staleBefore,
  );

  if (staleSources.length > 0 || staleArtifacts.length > 0) {
    await Promise.all([
      ...staleSources.map((source) =>
        db.source.update({
          where: { id: source.id },
          data: {
            status: "ERROR",
            errorMessage: "Die Verarbeitung hat zu lange gedauert. Bitte versuche es erneut.",
          },
        }),
      ),
      ...staleArtifacts.map((artifact) =>
        db.studioOutput.update({
          where: { id: artifact.id },
          data: {
            status: "ERROR",
            error: "Die Erstellung hat zu lange gedauert. Bitte versuche es erneut.",
          },
        }),
      ),
    ]);

    sources = sources.map((source) =>
      staleSources.some((entry) => entry.id === source.id)
        ? {
            ...source,
            status: "ERROR",
            errorMessage: "Die Verarbeitung hat zu lange gedauert. Bitte versuche es erneut.",
          }
        : source,
    );
    artifacts = artifacts.map((artifact) =>
      staleArtifacts.some((entry) => entry.id === artifact.id)
        ? {
            ...artifact,
            status: "ERROR",
            error: "Die Erstellung hat zu lange gedauert. Bitte versuche es erneut.",
          }
        : artifact,
    );
  }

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
