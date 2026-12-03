import "server-only";

import { getRawDb } from "@/lib/db";
import { createSampleWorkspace } from "@/lib/sample-workspace";
import { createSession, getCurrentUser, type SessionUser } from "./session";

export async function ensureAnonymousWorkspace(): Promise<{
  user: SessionUser;
  created: boolean;
}> {
  const current = await getCurrentUser();

  if (current) {
    const db = getRawDb();
    const notebookCount = await db.notebook.count({ where: { ownerId: current.id } });
    if (notebookCount === 0) {
      await createSampleWorkspace(current);
    }
    return { user: current, created: false };
  }

  const db = getRawDb();
  const user = await db.user.create({
    data: {
      kind: "ANONYMOUS",
      displayName: "Anonymes Konto",
    },
  });

  const sessionUser: SessionUser = {
    id: user.id,
    kind: user.kind,
    displayName: user.displayName,
    createdAt: user.createdAt,
  };

  await createSampleWorkspace(sessionUser);
  await createSession(user.id);

  return {
    user: sessionUser,
    created: true,
  };
}
