import { after } from "next/server";
import { generateArtifact } from "@/lib/ai/artifacts";
import { ARTIFACT_LABELS } from "@/lib/artifacts";
import { touchSession } from "@/lib/auth/session";
import { getUserDb } from "@/lib/db";
import { resolveModel } from "@/lib/models";
import { artifactGenerateSchema, firstZodError } from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 60;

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

  const parsed = artifactGenerateSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json({ error: firstZodError(parsed.error) }, { status: 400 });
  }

  const { notebookId, kind, sourceIds, noteIds, options } = parsed.data;
  const model = resolveModel("studio", parsed.data.model);
  const speechModel = resolveModel("speech", parsed.data.speechModel);
  const videoModel = resolveModel("video", parsed.data.videoModel);
  const hostVoice = parsed.data.hostVoice ?? "nova";
  const expertVoice = parsed.data.expertVoice ?? "onyx";
  const db = getUserDb(user);

  const notebook = await db.notebook.findFirst({
    where: { id: notebookId },
    select: { id: true },
  });

  if (!notebook) {
    return Response.json({ error: "Notebook nicht gefunden." }, { status: 404 });
  }

  const [sourceCount, noteCount] = await Promise.all([
    db.source.count({
      where: { notebookId, id: { in: sourceIds }, status: "READY" },
    }),
    db.note.count({ where: { notebookId, id: { in: noteIds } } }),
  ]);

  if (sourceCount + noteCount === 0) {
    return Response.json(
      { error: "Wähle mindestens eine fertig verarbeitete Quelle oder Notiz aus." },
      { status: 400 },
    );
  }

  const artifact = await db.studioOutput.create({
    data: {
      notebookId,
      kind,
      status: "GENERATING",
      title: ARTIFACT_LABELS[kind],
      content: "",
    },
  });

  after(async () => {
    await generateArtifact({
      artifactId: artifact.id,
      user,
      notebookId,
      kind,
      sourceIds,
      noteIds,
      options,
      model,
      speechModel,
      videoModel,
      hostVoice,
      expertVoice,
    });
  });

  return Response.json(
    {
      artifact: {
        id: artifact.id,
        kind: artifact.kind,
        title: artifact.title,
        status: artifact.status,
      },
    },
    { status: 202 },
  );
}
