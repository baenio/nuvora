import { RPCApiHandler } from "@zenstackhq/server/api";
import { NextRequestHandler } from "@zenstackhq/server/next";
import { getSessionUserFromRequest } from "@/lib/auth/session";
import { getPolicyDb, getUserDb } from "@/lib/db";
import { schema } from "@/zenstack/schema";

export const runtime = "nodejs";

const apiHandler = new RPCApiHandler({
  schema,
  queryOptions: {
    omit: {
      chunk: { embedding: true },
    },
    slicing: {
      includedModels: [
        "Notebook",
        "Source",
        "Chunk",
        "ChatMessage",
        "Citation",
        "Note",
        "StudioOutput",
        "AudioOverview",
        "MindMap",
        "Discovery",
      ] as const,
    },
  },
});

const handler = NextRequestHandler({
  apiHandler,
  getClient: async (request) => {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return getPolicyDb().$setAuth(undefined);
    }
    return getUserDb({ id: user.id, kind: user.kind });
  },
  useAppDir: true,
});

export { handler as DELETE, handler as GET, handler as PATCH, handler as POST, handler as PUT };
