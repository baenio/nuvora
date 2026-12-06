import "server-only";

import { getRawDb } from "@/lib/db";
import { createSession, getCurrentUser, type SessionUser } from "./session";

export async function ensureAnonymousWorkspace(): Promise<{
  user: SessionUser;
  created: boolean;
}> {
  const current = await getCurrentUser();

  if (current) {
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

  await createSession(user.id);

  return {
    user: sessionUser,
    created: true,
  };
}
